import { describe, expect, it, vi } from "vitest";
import { garminToken, request } from "./request.ts";

/** Answers each call with the next status or error in line, and records the waits instead of waiting. */
function service(...answers: (number | Error)[]) {
  const waits: number[] = [];
  const fetcher = vi.fn<typeof fetch>(() => {
    const answer = answers.shift() ?? 200;
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(new Response(answer === 200 ? " token-1 " : "gateway down", { status: answer }));
  });
  const wait = (ms: number) => {
    waits.push(ms);
    return Promise.resolve();
  };
  return { deps: { fetcher, wait }, fetcher, waits };
}

describe("request", () => {
  it("tries again, waiting longer each time, when the service is down", async () => {
    const { deps, waits } = service(504, new TypeError("fetch failed"), 200);
    expect((await request("Garmin", "https://garmin.test/x", {}, deps)).status).toBe(200);
    expect(waits).toEqual([30_000, 120_000]);
  });

  it("gives up after 4 tries and says what the service answered", async () => {
    const { deps, fetcher } = service(504, 504, 504, 503);
    await expect(request("Garmin", "https://garmin.test/x", {}, deps)).rejects.toThrow("Garmin answered 503: gateway down");
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it("says why when the service can't be reached at all", async () => {
    const down = () => new TypeError("fetch failed");
    await expect(request("Garmin", "https://garmin.test/x", {}, service(down(), down(), down(), down()).deps)).rejects.toThrow("Garmin could not be reached: fetch failed");
  });

  it("does not repeat a request the service refused", async () => {
    const { deps, fetcher } = service(400);
    await expect(request("Garmin", "https://garmin.test/x", {}, deps)).rejects.toThrow("Garmin answered 400");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("does not repeat when told to try once", async () => {
    const { deps, fetcher } = service(504);
    await expect(request("Garmin", "https://garmin.test/x", {}, deps, [])).rejects.toThrow("Garmin answered 504");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe("garminToken", () => {
  it("reads the plain-text token, after an outage too", async () => {
    expect(await garminToken("made-up-key", service(504, 200).deps)).toBe("token-1");
  });

  it("blames the key only when Garmin refuses it", async () => {
    await expect(garminToken("made-up-key", service(401).deps)).rejects.toThrow("Garmin refused the API key (401)");
    const outage = await garminToken("made-up-key", service(504, 504, 504, 504).deps).catch((error: unknown) => String(error));
    expect(outage).toContain("Garmin's token service answered 504");
    expect(outage).not.toContain("key");
  });
});
