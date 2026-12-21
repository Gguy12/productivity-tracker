import type { VapidKeys } from "./web-push";

/** A fresh made-up VAPID key pair for tests, with the public key to check signatures. */
export async function testVapidKeys(): Promise<{ keys: VapidKeys; verifyKey: CryptoKey }> {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  // Workers' types give exportKey one return type for every format.
  const raw = new Uint8Array((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer);
  const { d } = (await crypto.subtle.exportKey("jwk", pair.privateKey)) as { d?: string };
  const publicKey = btoa(String.fromCharCode(...raw)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return { keys: { publicKey, privateKey: d ?? "", subject: "mailto:owner@example.com" }, verifyKey: pair.publicKey };
}
