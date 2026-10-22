/**
 * The VAPID public key is embedded in the app on purpose: a phone needs it to
 * create a subscription. Only the matching private key stays on the server.
 * Stored as the base64url of the 65-byte uncompressed EC point, the form both
 * the browser and the push service expect.
 */
export const VAPID_PUBLIC_KEY =
  "BLpPuAIBNOFfcLbw4gdhicPvdyLLxmWlDD5fZN9m3GOtxFbjpx9yyonzY7FYt0Q6CVo6sAeaEKqba6hXzrxP73I";
