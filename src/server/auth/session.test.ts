import { describe, expect, it } from "vitest";
import { createSessionToken, isValidSessionToken } from "./session";

const secret = "test-secret-that-is-long-enough-123456";
const nowSec = 1_800_000_000;

describe("session tokens", () => {
  it("are valid before they expire", async () => {
    const token = await createSessionToken(secret, nowSec + 60);
    expect(await isValidSessionToken(secret, token, nowSec)).toBe(true);
  });

  it("stop working once expired", async () => {
    const token = await createSessionToken(secret, nowSec + 60);
    expect(await isValidSessionToken(secret, token, nowSec + 61)).toBe(false);
  });

  it("stop working when the server secret changes, which signs out every device", async () => {
    const token = await createSessionToken(secret, nowSec + 60);
    expect(
      await isValidSessionToken(
        "another-secret-that-is-long-enough-1",
        token,
        nowSec,
      ),
    ).toBe(false);
  });

  it("can't be extended by editing the expiry", async () => {
    const token = await createSessionToken(secret, nowSec + 60);
    const [, signature] = token.split(".");
    expect(
      await isValidSessionToken(
        secret,
        `${nowSec + 999_999}.${signature ?? ""}`,
        nowSec,
      ),
    ).toBe(false);
  });

  it("reject garbage", async () => {
    expect(await isValidSessionToken(secret, "", nowSec)).toBe(false);
    expect(await isValidSessionToken(secret, "abc", nowSec)).toBe(false);
    expect(await isValidSessionToken(secret, "123.%%%", nowSec)).toBe(false);
  });
});
