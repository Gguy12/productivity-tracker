import { describe, expect, it } from "vitest";
import {
  fakeIdToken,
  fakeTokenEndpoint,
  ownerClaims,
  TEST_CLIENT_ID,
} from "./fake-google";
import { googleSignInUrl, signedInEmailFromCode } from "./google-sign-in";

const nowSec = 1_800_000_000;
const settings = {
  clientId: TEST_CLIENT_ID,
  clientSecret: "test-secret",
  redirectUri: "https://app.example/cb",
};

function exchange(fetchFn: typeof fetch) {
  return signedInEmailFromCode({
    ...settings,
    fetch: fetchFn,
    code: "test-code",
    nowSec,
  });
}

describe("googleSignInUrl", () => {
  it("asks only for the email address", () => {
    const url = new URL(
      googleSignInUrl({
        clientId: TEST_CLIENT_ID,
        redirectUri: settings.redirectUri,
        state: "abc",
      }),
    );
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("scope")).toBe("openid email");
    expect(url.searchParams.get("state")).toBe("abc");
    expect(url.searchParams.get("redirect_uri")).toBe(settings.redirectUri);
  });
});

describe("signedInEmailFromCode", () => {
  it("returns the verified email from Google's answer", async () => {
    const result = await exchange(
      fakeTokenEndpoint({ id_token: fakeIdToken(ownerClaims(nowSec)) }),
    );
    expect(result).toEqual({
      ok: true,
      email: "owner@example.com",
      refreshToken: null,
    });
  });

  it("sends the code and app credentials to Google's token endpoint", async () => {
    let sent: { url: string; body: string } | undefined;
    const spy: typeof fetch = async (input, init) => {
      sent = {
        url: input instanceof Request ? input.url : input.toString(),
        body: typeof init?.body === "string" ? init.body : "",
      };
      return fakeTokenEndpoint({ id_token: fakeIdToken(ownerClaims(nowSec)) })(
        input,
        init,
      );
    };
    await exchange(spy);
    expect(sent?.url).toBe("https://oauth2.googleapis.com/token");
    const body = new URLSearchParams(sent?.body);
    expect(body.get("code")).toBe("test-code");
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.get("redirect_uri")).toBe(settings.redirectUri);
  });

  it("refuses an email Google has not verified", async () => {
    const token = fakeIdToken({
      ...ownerClaims(nowSec),
      email_verified: false,
    });
    expect(await exchange(fakeTokenEndpoint({ id_token: token }))).toEqual({
      ok: false,
      reason: "unverified email",
    });
  });

  it("refuses a token made for another app", async () => {
    const token = fakeIdToken({ ...ownerClaims(nowSec), aud: "someone-else" });
    expect(await exchange(fakeTokenEndpoint({ id_token: token }))).toEqual({
      ok: false,
      reason: "wrong app",
    });
  });

  it("refuses an expired token", async () => {
    const token = fakeIdToken({ ...ownerClaims(nowSec), exp: nowSec - 1 });
    expect(await exchange(fakeTokenEndpoint({ id_token: token }))).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("refuses a token from another issuer", async () => {
    const token = fakeIdToken({
      ...ownerClaims(nowSec),
      iss: "https://evil.example",
    });
    expect(await exchange(fakeTokenEndpoint({ id_token: token }))).toEqual({
      ok: false,
      reason: "wrong issuer",
    });
  });

  it("reports when Google rejects the code", async () => {
    const result = await exchange(
      fakeTokenEndpoint({ error: "invalid_grant" }, 400),
    );
    expect(result).toEqual({ ok: false, reason: "Google answered 400" });
  });

  it("reports when Google's answer changes shape", async () => {
    expect(await exchange(fakeTokenEndpoint({ access_token: "x" }))).toEqual({
      ok: false,
      reason: "unexpected answer",
    });
    expect(
      await exchange(fakeTokenEndpoint({ id_token: "not-a-jwt" })),
    ).toEqual({ ok: false, reason: "unexpected answer" });
  });
});
