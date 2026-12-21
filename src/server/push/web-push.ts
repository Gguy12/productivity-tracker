// Web Push without a payload: the push only wakes the app's service worker, which then asks the API what to show.
// So no health data passes through Apple's, Google's or Mozilla's push servers, and nothing needs encrypting; the
// request only has to prove it comes from this app (VAPID, RFC 8292).

export type VapidKeys = { publicKey: string; privateKey: string; subject: string };
export type PushResult = "sent" | "gone" | "failed";

// How long a push service keeps trying a device that is off: a reminder older than this is no use.
const TTL_SEC = 4 * 3600;
const JWT_LIFETIME_SEC = 12 * 3600;

const toBase64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function fromBase64Url(text: string): Uint8Array {
  const base64 = text.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(text.length / 4) * 4, "=");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

const encodeJson = (value: unknown) => toBase64Url(new TextEncoder().encode(JSON.stringify(value)));

/** The private key is the raw 32-byte P-256 scalar; WebCrypto wants it as a JWK with the public point beside it. */
async function importPrivateKey(keys: VapidKeys): Promise<CryptoKey> {
  const point = fromBase64Url(keys.publicKey);
  if (point.length !== 65 || point[0] !== 4) throw new Error("VAPID_PUBLIC_KEY is not an uncompressed P-256 point");
  const jwk = { kty: "EC", crv: "P-256", d: keys.privateKey, x: toBase64Url(point.slice(1, 33)), y: toBase64Url(point.slice(33)), ext: true };
  return crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
}

/** A signed ES256 token saying this app may push to `endpoint`'s push service until it expires. */
export async function vapidToken(keys: VapidKeys, endpoint: string, now: Date): Promise<string> {
  const unsigned = `${encodeJson({ typ: "JWT", alg: "ES256" })}.${encodeJson({
    aud: new URL(endpoint).origin,
    exp: Math.floor(now.getTime() / 1000) + JWT_LIFETIME_SEC,
    sub: keys.subject,
  })}`;
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await importPrivateKey(keys), new TextEncoder().encode(unsigned));
  return `${unsigned}.${toBase64Url(new Uint8Array(signature))}`;
}

/** Wakes one device. "gone" means the device dropped the subscription, so it should be forgotten. */
export async function sendPush(fetcher: typeof fetch, endpoint: string, keys: VapidKeys, now: Date): Promise<PushResult> {
  const response = await fetcher(endpoint, {
    method: "POST",
    headers: { TTL: String(TTL_SEC), Urgency: "normal", Authorization: `vapid t=${await vapidToken(keys, endpoint, now)}, k=${keys.publicKey}` },
  });
  if (response.ok) return "sent";
  if (response.status === 404 || response.status === 410) return "gone";
  console.warn(`Push to ${new URL(endpoint).origin} failed with status ${response.status}`);
  return "failed";
}
