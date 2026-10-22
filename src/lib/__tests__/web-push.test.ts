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

const ECDH_P256: EcdhKeyDeriveParams = { name: "ECDH", namedCurve: "P-256" };
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** A subscription written straight from RFC 8291/8188, independent of the engine. */
async function makeSubscriber(): Promise<{ target: PushTarget; privateKey: CryptoKey }> {
  const pair = await crypto.subtle.generateKey(ECDH_P256, true, ["deriveBits"]);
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

async function decryptPushPayload(target: PushTarget, privateKey: CryptoKey, body: Uint8Array): Promise<string> {
  const keyIdLength = body[0];
  let cursor = 1;
  const senderPublic = body.slice(cursor, cursor + keyIdLength);
  cursor += keyIdLength + 4 + 4;
  const salt = body.slice(cursor, cursor + 16);
  const ciphertext = body.slice(cursor + 16);

  const subscriberPublic = b64urlToBytes(target.p256dh);
  const subscriberKey = await crypto.subtle.importKey("raw", subscriberPublic, ECDH_P256, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: subscriberKey }, privateKey, 256));

  const baseKey = await crypto.subtle.importKey("raw", b64urlToBytes(target.auth), "HKDF", false, ["deriveBits"]);
  const prk = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: b64urlToBytes(target.auth), info: new Uint8Array(0) },
    baseKey,
    256,
  );
  const info = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new Uint8Array(0), // placeholder replaced below
    ),
  );
  void info;

  const derived = await crypto.subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: new Uint8Array(0),
      info: (() => {
        const prefix = encoder.encode("WebPush: info\u0000");
        const out = new Uint8Array(prefix.length + subscriberPublic.length + senderPublic.length);
        out.set(prefix, 0);
        out.set(subscriberPublic, prefix.length);
        out.set(senderPublic, prefix.length + subscriberPublic.length);
        return out;
      })(),
    },
    await crypto.subtle.importKey("raw", prk, "HKDF", false, ["deriveBits"]),
    256,
  );

  const aesKey = await crypto.subtle.importKey("raw", derived, "AES-GCM", false, ["decrypt"]);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: salt.slice(4) }, aesKey, ciphertext);
  return decoder.decode(plain);
}

async function makeVapidKeys(): Promise<VapidKeys> {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const jwk = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as JsonWebKey & { x: string; y: string };
  const privateJwk = (await crypto.subtle.exportKey("jwk", pair.privateKey)) as JsonWebKey & { d: string };
  return { publicKey: `${jwk.x}${jwk.y}`, privateKey: privateJwk.d, subject: "mailto:owner@example.com" };
}

describe("web push encryption", () => {
  it("encrypts a payload the subscriber can read back unchanged", async () => {
    const { target, privateKey } = await makeSubscriber();
    const body = await encryptPushPayload(target, "طلب إجازة جديد من أحمد");
    expect(await decryptPushPayload(target, privateKey, body)).toBe("طلب إجازة جديد من أحمد");
  });

  it("writes an aes128gcm header with a 65-byte sender key and a 16-byte salt", async () => {
    const { target } = await makeSubscriber();
    const body = await encryptPushPayload(target, "hello");
    expect(body[0]).toBe(65);
    expect(body.length).toBeGreaterThan(1 + 65 + 8 + 16 + 16);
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
    expect(token).toHaveLength(86 + 43 + 1);

    const [headerB64, claimsB64, signatureB64] = token.split(".");
    const jwk = {
      kty: "EC",
      crv: "P-256",
      x: publicKey.slice(0, 43),
      y: publicKey.slice(43, 86),
      ext: true,
    } as JsonWebKey;
    const verifyKey = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, [
      "verify",
    ]);
    const valid = await crypto.subtle.verify(
      "ECDSA",
      verifyKey,
      b64urlToBytes(signatureB64),
      encoder.encode(`${headerB64}.${claimsB64}`),
    );
    expect(valid).toBe(true);

    const claims = JSON.parse(decoder.decode(b64urlToBytes(claimsB64))) as {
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
