import { describe, expect, it } from "vitest";
import { seal, unseal } from "./token-box";

const SECRET = "a-session-secret-of-at-least-32-chars";

describe("token box", () => {
  it("opens what it sealed, and the sealed text doesn't contain the original", async () => {
    const sealed = await seal(SECRET, "refresh-token-123");
    expect(sealed).not.toContain("refresh-token-123");
    expect(await unseal(SECRET, sealed)).toBe("refresh-token-123");
  });
  it("refuses another secret or a changed box", async () => {
    const sealed = await seal(SECRET, "refresh-token-123");
    expect(await unseal(`${SECRET}-other`, sealed)).toBeNull();
    expect(await unseal(SECRET, `${sealed.slice(0, -2)}AA`)).toBeNull();
    expect(await unseal(SECRET, "nonsense")).toBeNull();
  });
});
