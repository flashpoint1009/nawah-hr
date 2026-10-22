/**
 * Web Push built only from Web Crypto + fetch so the identical code runs in the
 * dev server and in the published server runtime.
 *
 * Payloads follow RFC 8291 (aes128gcm content coding) and authorisation follows
 * RFC 8292 (VAPID). No Node-only module is imported.
 */

export type PushTarget = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

export type VapidKeys = {
  publicKey: string;
  privateKey: string;
  subject: string;
};

export type PushSendResult = {
  ok: boolean;
  status: number;
  /** The push service no longer knows this subscription — it can be dropped. */
  expired: boolean;
};

const ECDH_P256: EcdhKeyDeriveParams = { name: "ECDH", namedCurve: "P-256" };
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function bytesToB64url(bytes: Uint8Array): string {
  let bin = "";
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function b64urlToBytes(value: string): Uint8Array {
  const b64 = value
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(value.length / 4) * 4, "=");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function hkdfExtract(salt: Uint8Array, secret: Uint8Array): Promise<ArrayBuffer> {
  const baseKey = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info: new Uint8Array(0) }, baseKey, 256);
}

async function hkdfExpand(prk: ArrayBuffer, info: Uint8Array, bits: number): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey("raw", prk, "HKDF", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(0), info }, key, bits);
}

async function deriveContentKey(
  shared: Uint8Array,
  authSecret: Uint8Array,
  subscriberPublic: Uint8Array,
  senderPublic: Uint8Array,
): Promise<Uint8Array> {
  const prk = await hkdfExtract(authSecret, shared);
  const info = concatBytes(encoder.encode("WebPush: info\u0000"), subscriberPublic, senderPublic);
  return new Uint8Array(await hkdfExpand(prk, info, 256));
}

/** Encrypts a payload for one subscription and returns the full request body. */
export async function encryptPushPayload(target: PushTarget, payload: string): Promise<Uint8Array> {
  const subscriberPublic = b64urlToBytes(target.p256dh);
  const authSecret = b64urlToBytes(target.auth);
  const subscriberKey = await crypto.subtle.importKey("raw", subscriberPublic, ECDH_P256, false, []);
  const senderPair = await crypto.subtle.generateKey(ECDH_P256, true, ["deriveBits"]);
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: subscriberKey }, senderPair.privateKey, 256),
  );
  const senderPublic = new Uint8Array(await crypto.subtle.exportKey("raw", senderPair.publicKey));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await deriveContentKey(shared, authSecret, subscriberPublic, senderPublic);

  // RFC 8188 aes128gcm header: key id, delta, max record size, then the salt.
  const header = concatBytes(
    new Uint8Array([senderPublic.length]),
    senderPublic,
    new Uint8Array([0, 0, 0x10, 0x00]),
    new Uint8Array([0, 0, 0x10, 0x00]),
    salt,
  );

  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: salt.slice(4) }, aesKey, encoder.encode(payload)),
  );
  return concatBytes(header, encrypted);
}

function importVapidPrivateKey(keys: VapidKeys): Promise<CryptoKey> {
  const raw = b64urlToBytes(keys.publicKey);
  const jwk: JsonWebKey = {
    kty: "EC",
    crv: "P-256",
    x: bytesToB64url(raw.slice(1, 33)),
    y: bytesToB64url(raw.slice(33, 65)),
    d: keys.privateKey,
    ext: true,
  };
  return crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
}

/** Builds the `Authorization: vapid t=..., k=...` header for one push endpoint. */
export async function createVapidAuthorization(
  keys: VapidKeys,
  endpoint: string,
  lifetimeSeconds = 43200,
): Promise<string> {
  const header = bytesToB64url(encoder.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = bytesToB64url(
    encoder.encode(
      JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: Math.floor(Date.now() / 1000) + lifetimeSeconds,
        sub: keys.subject,
      }),
    ),
  );
  const signingInput = `${header}.${claims}`;
  const privateKey = await importVapidPrivateKey(keys);
  const signature = new Uint8Array(
    await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, encoder.encode(signingInput)),
  );
  return `vapid t=${signingInput}.${bytesToB64url(signature)}, k=${keys.publicKey}`;
}

/** Delivers one payload, reporting whether the subscription is still valid. */
export async function sendPush(
  target: PushTarget,
  payload: string,
  keys: VapidKeys,
  ttlSeconds = 3600,
): Promise<PushSendResult> {
  const authorization = await createVapidAuthorization(keys, target.endpoint);
  const body = (await encryptPushPayload(target, payload)).slice().buffer;
  const response = await fetch(target.endpoint, {
    method: "POST",
    headers: {
      TTL: String(ttlSeconds),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      Authorization: authorization,
    },
    body,
  });
  return { ok: response.ok, status: response.status, expired: response.status === 404 || response.status === 410 };
}

/** The JSON a service worker expects to turn into a system notification. */
export function pushPayload(options: { title: string; body?: string | null; tag?: string; url?: string }): string {
  return JSON.stringify({
    title: options.title,
    body: options.body ?? "",
    tag: options.tag ?? "nawah",
    url: options.url ?? "/m",
  });
}

export function decodePushPayload(raw: string): { title: string; body: string; tag: string; url: string } {
  const parsed = JSON.parse(raw) as Partial<{ title: string; body: string; tag: string; url: string }>;
  return {
    title: typeof parsed.title === "string" ? parsed.title : "نواة",
    body: typeof parsed.body === "string" ? parsed.body : "",
    tag: typeof parsed.tag === "string" ? parsed.tag : "nawah",
    url: typeof parsed.url === "string" ? parsed.url : "/m",
  };
}

export { decoder as pushTextDecoder };
