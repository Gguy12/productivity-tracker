import { describe, expect, it } from "vitest";
import { testVapidKeys } from "./test-vapid-keys";
import { fromBase64Url, sendPush, vapidToken } from "./web-push";

const NOW = new Date("2026-12-24T06:00:00Z");
const ENDPOINT = "https://push.example.com/send/abc123";

const decode = (part: string) => JSON.parse(new TextDecoder().decode(fromBase64Url(part))) as Record<string, unknown>;

describe("vapidToken", () => {
  it("is an ES256 token for the push service's origin that the public key verifies", async () => {
    const { keys, verifyKey } = await testVapidKeys();
    const [header = "", claims = "", signature = ""] = (await vapidToken(keys, ENDPOINT, NOW)).split(".");
    expect(decode(header)).toEqual({ typ: "JWT", alg: "ES256" });
    expect(decode(claims)).toEqual({ aud: "https://push.example.com", exp: NOW.getTime() / 1000 + 12 * 3600, sub: "mailto:owner@example.com" });
    const valid = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, verifyKey, fromBase64Url(signature), new TextEncoder().encode(`${header}.${claims}`));
    expect(valid).toBe(true);
  });

  it("refuses a public key that isn't a P-256 point", async () => {
    const { keys } = await testVapidKeys();
    await expect(vapidToken({ ...keys, publicKey: "AAAA" }, ENDPOINT, NOW)).rejects.toThrow(/VAPID_PUBLIC_KEY/);
  });
});

describe("sendPush", () => {
  const answering = (status: number) => {
    const requests: Request[] = [];
    const fetcher: typeof fetch = (input, init) => {
      requests.push(new Request(input, init));
      return Promise.resolve(new Response(null, { status }));
    };
    return { fetcher, requests };
  };

  it("posts an empty push with the VAPID authorization and a time to live", async () => {
    const { keys } = await testVapidKeys();
    const { fetcher, requests } = answering(201);
    expect(await sendPush(fetcher, ENDPOINT, keys, NOW)).toBe("sent");
    const [request] = requests;
    expect(request?.method).toBe("POST");
    expect(request?.headers.get("TTL")).toBe("14400");
    expect(request?.headers.get("Authorization")).toMatch(new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${keys.publicKey}$`));
    expect(await request?.text()).toBe("");
  });

  it("says a subscription is gone when the push service answers 410 or 404", async () => {
    const { keys } = await testVapidKeys();
    expect(await sendPush(answering(410).fetcher, ENDPOINT, keys, NOW)).toBe("gone");
    expect(await sendPush(answering(404).fetcher, ENDPOINT, keys, NOW)).toBe("gone");
  });

  it("reports other errors as failed, so the subscription is kept for next time", async () => {
    const { keys } = await testVapidKeys();
    expect(await sendPush(answering(429).fetcher, ENDPOINT, keys, NOW)).toBe("failed");
  });
});
