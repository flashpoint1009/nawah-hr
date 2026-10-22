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

/** Key generation needs a curve; key derivation only needs the other public key. */
const ECDH_KEY_GEN = { name: "ECDH", namedCurve: "P-256" } as const;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Copies bytes into a fresh ArrayBuffer-backed view, the shape crypto calls expect. */
function bufferSource(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(bytes.length);
  out.set(bytes);
  return out;
}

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

function concatBytes(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function hmacSha256(keyBytes: Uint8Array, data: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey(
    "raw",
    bufferSource(keyBytes),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, bufferSource(data)));
}

/** RFC 5869 HKDF-Extract: PRK = HMAC(salt, ikm). */
function hkdfExtract(salt: Uint8Array, ikm: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  return hmacSha256(salt, ikm);
}

/** RFC 5869 HKDF-Expand: the T(1) || T(2) || ... chain. */
async function hkdfExpand(
  prk: Uint8Array,
  info: Uint8Array,
  length: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const out = new Uint8Array(length);
  let previous = new Uint8Array(0);
  for (let index = 1, written = 0; written < length; index += 1) {
    previous = await hmacSha256(prk, concatBytes(previous, info, new Uint8Array([index])));
    out.set(previous.subarray(0, Math.min(previous.length, length - written)), written);
    written += previous.length;
  }
  return out;
}

async function hkdf(
  salt: Uint8Array,
  ikm: Uint8Array,
  info: Uint8Array,
  length: number,
): Promise<Uint8Array<ArrayBuffer>> {
  return hkdfExpand(await hkdfExtract(salt, ikm), info, length);
}

/** RFC 8291 §4.2: the secret both sides can rebuild from the header alone. */
function derivePushSecret(
  shared: Uint8Array,
  authSecret: Uint8Array,
  subscriberPublic: Uint8Array,
  senderPublic: Uint8Array,
): Promise<Uint8Array<ArrayBuffer>> {
  const info = concatBytes(encoder.encode("WebPush: info\u0000"), subscriberPublic, senderPublic);
  return hkdf(authSecret, shared, info, 32);
}

const RECORD_SIZE = 4096;
const CONTENT_KEY_INFO = encoder.encode("Content-Encoding: aes128gcm\u0000");
const NONCE_INFO = encoder.encode("Content-Encoding: nonce\u0000");

/** Encrypts a payload for one subscription and returns the full request body. */
export async function encryptPushPayload(target: PushTarget, payload: string): Promise<Uint8Array> {
  const subscriberPublic = b64urlToBytes(target.p256dh);
  const authSecret = b64urlToBytes(target.auth);
  const subscriberKey = await crypto.subtle.importKey(
    "raw",
    bufferSource(subscriberPublic),
    ECDH_KEY_GEN,
    false,
    [],
  );
  const senderPair = (await crypto.subtle.generateKey(ECDH_KEY_GEN, true, ["deriveBits"])) as CryptoKeyPair;
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: subscriberKey }, senderPair.privateKey, 256),
  );
  const senderPublic = new Uint8Array(await crypto.subtle.exportKey("raw", senderPair.publicKey));
  const secret = await derivePushSecret(shared, authSecret, subscriberPublic, senderPublic);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hkdfExtract(salt, secret);
  const contentKey = await hkdfExpand(prk, CONTENT_KEY_INFO, 16);
  const nonce = await hkdfExpand(prk, NONCE_INFO, 12);

  // One record holds anything a push service accepts: the plaintext plus its
  // 0x02 "last record" delimiter.
  const plaintext = concatBytes(encoder.encode(payload), new Uint8Array([2]));
  if (plaintext.length > RECORD_SIZE - 17) throw new Error("Push payload is too large to send");
  const aesKey = await crypto.subtle.importKey("raw", bufferSource(contentKey), "AES-GCM", false, ["encrypt"]);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: bufferSource(nonce) }, aesKey, bufferSource(plaintext)),
  );

  // RFC 8188 aes128gcm header: salt, record size, then the sender's public key.
  const header = new Uint8Array(16 + 4 + 1 + senderPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, RECORD_SIZE, false);
  header[20] = senderPublic.length;
  header.set(senderPublic, 21);
  return concatBytes(header, ciphertext);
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
