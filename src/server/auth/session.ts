import { bytesEqual, fromBase64Url, toBase64Url } from "./encoding";

// A token is "<expiry in Unix seconds>.<signature>". Nothing is stored on the server,
// so changing SESSION_SECRET signs out every device at once.

async function sign(secret: string, message: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)),
  );
}

export async function createSessionToken(
  secret: string,
  expiresAtSec: number,
): Promise<string> {
  const expiry = String(expiresAtSec);
  return `${expiry}.${toBase64Url(await sign(secret, expiry))}`;
}

export async function isValidSessionToken(
  secret: string,
  token: string,
  nowSec: number,
): Promise<boolean> {
  const [expiry, signatureText, extra] = token.split(".");
  if (expiry === undefined || !/^\d+$/.test(expiry) || extra !== undefined)
    return false;
  const signature = fromBase64Url(signatureText ?? "");
  if (!signature?.length) return false;
  if (!bytesEqual(await sign(secret, expiry), signature)) return false;
  return Number(expiry) > nowSec;
}
