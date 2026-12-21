// Made-up Google responses for tests. Nothing here talks to Google.
import { toBase64Url } from "../auth/encoding";

export const TEST_CLIENT_ID = "test-client.apps.googleusercontent.com";

type IdTokenClaims = {
  email?: unknown;
  email_verified?: unknown;
  aud?: unknown;
  iss?: unknown;
  exp?: unknown;
};

export function fakeIdToken(claims: IdTokenClaims): string {
  const encode = (value: object) =>
    toBase64Url(new TextEncoder().encode(JSON.stringify(value)));
  return `${encode({ alg: "RS256" })}.${encode(claims)}.fake-signature`;
}

export function ownerClaims(nowSec: number): IdTokenClaims {
  return {
    email: "owner@example.com",
    email_verified: true,
    aud: TEST_CLIENT_ID,
    iss: "https://accounts.google.com",
    exp: nowSec + 3600,
  };
}

/** A fetch that answers the token request with the given body and status. */
export function fakeTokenEndpoint(body: unknown, status = 200): typeof fetch {
  return () =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    );
}
