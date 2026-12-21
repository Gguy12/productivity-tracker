import { fromBase64Url, toBase64Url } from "./encoding";

// Seals a stored credential (the calendar refresh token) with AES-GCM, using a key derived from SESSION_SECRET.
// A copy of the database alone is then useless. Changing SESSION_SECRET means connecting the calendar again.
const INFO = new TextEncoder().encode("calendar-refresh-token");
const IV_BYTES = 12;

async function keyFrom(secret: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    "HKDF",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: INFO },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function seal(secret: string, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await keyFrom(secret),
    new TextEncoder().encode(text),
  );
  return `${toBase64Url(iv)}.${toBase64Url(new Uint8Array(sealed))}`;
}

/** The original text, or null if it was sealed with another secret or changed. */
export async function unseal(
  secret: string,
  sealed: string,
): Promise<string | null> {
  const [ivText = "", dataText = ""] = sealed.split(".");
  const iv = fromBase64Url(ivText);
  const data = fromBase64Url(dataText);
  if (iv?.length !== IV_BYTES || !data) return null;
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      await keyFrom(secret),
      data,
    );
    return new TextDecoder().decode(plain);
  } catch (error) {
    console.warn(
      "Stored calendar token could not be opened",
      error instanceof Error ? error.name : "unknown",
    );
    return null;
  }
}
