import { z } from "zod";
import { fromBase64Url } from "../auth/encoding";

// Google's sign-in (OpenID Connect). The ID token comes straight from Google's token endpoint over
// HTTPS, so its signature need not be checked again; its audience, issuer and expiry still are.
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);

const tokenAnswerSchema = z.object({
  id_token: z.string(),
  refresh_token: z.string().optional(),
});
const claimsSchema = z.object({
  email: z.string(),
  email_verified: z.boolean(),
  aud: z.string(),
  iss: z.string(),
  exp: z.number(),
});

export type SignInResult =
  | { ok: true; email: string; refreshToken: string | null }
  | { ok: false; reason: string };

type UrlOptions = { clientId: string; redirectUri: string; state: string };

export function googleSignInUrl({ clientId, redirectUri, state }: UrlOptions) {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email",
    state,
    prompt: "select_account",
  });
  return `${AUTH_URL}?${params.toString()}`;
}

/** Asks for extra scopes with offline access, so Google returns a refresh token the server can keep. */
export function googleConsentUrl({
  clientId,
  redirectUri,
  state,
  scopes,
}: UrlOptions & { scopes: string[] }) {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: ["openid", "email", ...scopes].join(" "),
    state,
    access_type: "offline",
    // Without "consent" Google sends a refresh token only the first time.
    prompt: "consent select_account",
  });
  return `${AUTH_URL}?${params.toString()}`;
}

function decodeClaims(idToken: string): unknown {
  const payload = fromBase64Url(idToken.split(".")[1] ?? "");
  if (!payload?.length) return null;
  try {
    return JSON.parse(new TextDecoder().decode(payload));
  } catch {
    // Not JSON: treated as a changed format by the schema check below.
    return null;
  }
}

type ExchangeOptions = {
  fetch: typeof fetch;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  code: string;
  nowSec: number;
};

export async function signedInEmailFromCode(
  options: ExchangeOptions,
): Promise<SignInResult> {
  const response = await options.fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: options.code,
      client_id: options.clientId,
      client_secret: options.clientSecret,
      redirect_uri: options.redirectUri,
      grant_type: "authorization_code",
    }).toString(),
  });
  if (!response.ok)
    return { ok: false, reason: `Google answered ${response.status}` };

  const answer = tokenAnswerSchema.safeParse(await response.json());
  if (!answer.success) return { ok: false, reason: "unexpected answer" };
  const claims = claimsSchema.safeParse(decodeClaims(answer.data.id_token));
  if (!claims.success) return { ok: false, reason: "unexpected answer" };

  const { email, email_verified, aud, iss, exp } = claims.data;
  if (aud !== options.clientId) return { ok: false, reason: "wrong app" };
  if (!ISSUERS.has(iss)) return { ok: false, reason: "wrong issuer" };
  if (exp <= options.nowSec) return { ok: false, reason: "expired" };
  if (!email_verified) return { ok: false, reason: "unverified email" };
  return { ok: true, email, refreshToken: answer.data.refresh_token ?? null };
}
