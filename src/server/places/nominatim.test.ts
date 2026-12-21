import { describe, expect, it } from "vitest";
import { searchPlaces } from "./nominatim";

function answer(body: unknown, status = 200) {
  const asked: { url: string; userAgent: string | null }[] = [];
  const fetcher: typeof fetch = (input, init) => {
    asked.push({ url: input instanceof Request ? input.url : input.toString(), userAgent: new Headers(init?.headers).get("User-Agent") });
    return Promise.resolve(new Response(typeof body === "string" ? body : JSON.stringify(body), { status }));
  };
  return { fetcher, asked };
}

const GYM = { lat: "32.0861", lon: "34.7892", display_name: "Example Gym, Example Street, Tel Aviv", name: "Example Gym" };

describe("searchPlaces", () => {
  it("turns search results into named places with coordinates", async () => {
    const { fetcher, asked } = answer([GYM]);
    expect(await searchPlaces(fetcher, "example gym")).toEqual({
      kind: "found",
      places: [{ lat: 32.0861, lng: 34.7892, name: "Example Gym", address: "Example Gym, Example Street, Tel Aviv" }],
    });
    expect(asked[0]?.url).toContain("q=example+gym");
    expect(asked[0]?.userAgent).toMatch(/productivity-tracker/);
  });

  it("names a result without a name by the start of its address", async () => {
    const { fetcher } = answer([{ ...GYM, name: "" }]);
    expect(await searchPlaces(fetcher, "x")).toMatchObject({ places: [{ name: "Example Gym" }] });
  });

  it("finds nothing when there are no results", async () => {
    expect(await searchPlaces(answer([]).fetcher, "nowhere")).toEqual({ kind: "found", places: [] });
  });

  it("says when it is asked too often", async () => {
    expect(await searchPlaces(answer("slow down", 429).fetcher, "x")).toEqual({ kind: "busy" });
  });

  it("fails on a server error or a changed format", async () => {
    expect(await searchPlaces(answer("", 500).fetcher, "x")).toEqual({ kind: "failed" });
    expect(await searchPlaces(answer({ results: [] }).fetcher, "x")).toEqual({ kind: "failed" });
  });

  it("drops results off the globe", async () => {
    expect(await searchPlaces(answer([{ ...GYM, lat: "123" }]).fetcher, "x")).toEqual({ kind: "found", places: [] });
  });
});
