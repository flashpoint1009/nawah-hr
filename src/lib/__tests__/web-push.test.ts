import { describe, expect, it } from "vitest";
import { webcrypto } from "node:crypto";
import {
  b64urlToBytes,
  bytesToB64url,
  createVapidAuthorization,
  encryptPushPayload,
  pushPayload,
  type PushTarget,
  type VapidKeys,
} from "../web-push";

if (!globalThis.crypto?.subtle) {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto });
}

const ECDH_KEY_GEN = { name: "ECDH", namedCurve: "P-256" } as const;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Copies bytes into a fresh ArrayBuffer-backed view, the shape crypto calls expect. */
function bufferSource(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(bytes.length);
  out.set(bytes);
  return out;
}

function joinBytes(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const imported = await crypto.subtle.importKey(
    "raw",
    bufferSource(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", imported, bufferSource(data)));
}

async function hkdfExpand(prk: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array<ArrayBuffer>> {
  const out = new Uint8Array(length);
  let previous = new Uint8Array(0);
  for (let index = 1, written = 0; written < length; index += 1) {
    previous = await hmac(prk, joinBytes(previous, info, new Uint8Array([index])));
    out.set(previous.subarray(0, Math.min(previous.length, length - written)), written);
    written += previous.length;
  }
  return out;
}

/** A subscription written straight from RFC 8291/8188, independent of the engine. */
async function makeSubscriber(): Promise<{ target: PushTarget; privateKey: CryptoKey }> {
  const pair = (await crypto.subtle.generateKey(ECDH_KEY_GEN, true, ["deriveBits"])) as CryptoKeyPair;
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const authSecret = crypto.getRandomValues(new Uint8Array(16));
  return {
    privateKey: pair.privateKey,
    target: {
      endpoint: "https://push.example.com/subscriptions/abc",
      p256dh: bytesToB64url(raw),
      auth: bytesToB64url(authSecret),
    },
  };
}

/** Rebuilds the content key from the header and reads the record back. */
async function decryptPushPayload(target: PushTarget, privateKey: CryptoKey, body: Uint8Array): Promise<string> {
  const bytes = new Uint8Array(body);
  const salt = bytes.slice(0, 16);
  const senderPublic = bytes.slice(21, 21 + (bytes[20] ?? 0));
  const ciphertext = bytes.slice(21 + (bytes[20] ?? 0));

  const subscriberPublic = b64urlToBytes(target.p256dh);
  const authSecret = b64urlToBytes(target.auth);
  const senderKey = await crypto.subtle.importKey("raw", bufferSource(senderPublic), ECDH_KEY_GEN, false, []);
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: senderKey }, privateKey, 256),
  );

  const secret = await hkdfExpand(
    await hmac(bufferSource(authSecret), bufferSource(shared)),
    joinBytes(encoder.encode("WebPush: info\u0000"), bufferSource(subscriberPublic), bufferSource(senderPublic)),
    32,
  );
  const prk = await hmac(bufferSource(salt), bufferSource(secret));
  const contentKey = await hkdfExpand(prk, encoder.encode("Content-Encoding: aes128gcm\u0000"), 16);
  const nonce = await hkdfExpand(prk, encoder.encode("Content-Encoding: nonce\u0000"), 12);

  const aesKey = await crypto.subtle.importKey("raw", bufferSource(contentKey), "AES-GCM", false, ["decrypt"]);
  const plain = new Uint8Array(
    await crypto.subtle.decrypt({ name: "AES-GCM", iv: bufferSource(nonce) }, aesKey, bufferSource(ciphertext)),
  );
  return decoder.decode(plain.subarray(0, plain.length - 1)); // drop the record delimiter
}

async function makeVapidKeys(): Promise<VapidKeys> {
  const pair = (await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const privateJwk = (await crypto.subtle.exportKey("jwk", pair.privateKey)) as JsonWebKey & { d: string };
  return { publicKey: bytesToB64url(raw), privateKey: privateJwk.d, subject: "mailto:owner@example.com" };
}

describe("web push encryption", () => {
  it("encrypts a payload the subscriber can read back unchanged", async () => {
    const { target, privateKey } = await makeSubscriber();
    const body = await encryptPushPayload(target, "طلب إجازة جديد من أحمد");
    expect(await decryptPushPayload(target, privateKey, body)).toBe("طلب إجازة جديد من أحمد");
  });

  it("writes an aes128gcm header: salt, record size, then a 65-byte sender key", async () => {
    const { target } = await makeSubscriber();
    const body = await encryptPushPayload(target, "hello");
    expect(body[20]).toBe(65);
    const view = new DataView(body.buffer, body.byteOffset, body.byteLength);
    expect(view.getUint32(16)).toBe(4096);
    expect(body.length).toBe(16 + 4 + 1 + 65 + "hello".length + 1 + 16);
  });

  it("refuses a payload a push service would reject", async () => {
    const { target } = await makeSubscriber();
    await expect(encryptPushPayload(target, "x".repeat(5000))).rejects.toThrow("too large");
  });

  it("produces a different ciphertext for the same payload twice", async () => {
    const { target } = await makeSubscriber();
    const first = await encryptPushPayload(target, "مرحبا");
    const second = await encryptPushPayload(target, "مرحبا");
    expect(bytesToB64url(first)).not.toBe(bytesToB64url(second));
  });

  it("packages the notification fields the service worker needs", () => {
    expect(pushPayload({ title: "طلب سلفة", body: "من سارة", tag: "request_new" })).toBe(
      JSON.stringify({ title: "طلب سلفة", body: "من سارة", tag: "request_new", url: "/m" }),
    );
  });
});

describe("vapid authorisation", () => {
  it("signs a token the push service can verify with the public key", async () => {
    const keys = await makeVapidKeys();
    const header = await createVapidAuthorization(keys, "https://fcm.googleapis.com/fcm/send/xyz", 60);
    const match = header.match(/^vapid t=(.+), k=(.+)$/);
    expect(match).not.toBeNull();
    const [, token, publicKey] = match as unknown as [string, string, string];
    expect(publicKey).toBe(keys.publicKey);
    expect(publicKey).toHaveLength(87);

    const [headerB64 = "", claimsB64 = "", signatureB64 = ""] = token.split(".");
    const raw = b64urlToBytes(publicKey);
    const jwk = {
      kty: "EC",
      crv: "P-256",
      x: bytesToB64url(raw.slice(1, 33)),
      y: bytesToB64url(raw.slice(33, 65)),
      ext: true,
    } as JsonWebKey;
    const verifyKey = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, [
      "verify",
    ]);
    const valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      verifyKey,
      bufferSource(b64urlToBytes(signatureB64)),
      encoder.encode(`${headerB64}.${claimsB64}`),
    );
    expect(valid).toBe(true);

    const claims = JSON.parse(decoder.decode(bufferSource(b64urlToBytes(claimsB64)))) as {
      aud: string;
      exp: number;
      sub: string;
    };
    expect(claims.aud).toBe("https://fcm.googleapis.com");
    expect(claims.sub).toBe("mailto:owner@example.com");
    expect(claims.exp).toBeGreaterThan(Math.floor(Date.now() / 1000) + 50);
    expect(claims.exp).toBeLessThan(Math.floor(Date.now() / 1000) + 120);
  });
});
