import { describe, expect, it } from "vitest";
import { testApp } from "./testing/test-app";

const NOW = new Date("2026-12-21T09:00:00Z");
const search = (status: number, body: unknown): typeof fetch => () => Promise.resolve(new Response(JSON.stringify(body), { status }));

describe("GET /api/v1/places/search", () => {
  it("finds places by name", async () => {
    const app = testApp(NOW, {}, search(200, [{ lat: "32.0861", lon: "34.7892", display_name: "Example Gym, Tel Aviv", name: "Example Gym" }]));
    expect(await (await app.get("/api/v1/places/search?q=example%20gym")).json()).toEqual({
      places: [{ lat: 32.0861, lng: 34.7892, name: "Example Gym", address: "Example Gym, Tel Aviv" }],
    });
  });

  it("refuses an empty search", async () => {
    expect((await testApp(NOW).get("/api/v1/places/search?q=%20")).status).toBe(400);
  });

  it("passes on that the search service is busy", async () => {
    expect((await testApp(NOW, {}, search(429, {})).get("/api/v1/places/search?q=gym")).status).toBe(429);
  });

  it("needs login", async () => {
    expect((await testApp(NOW).anonymous("/api/v1/places/search?q=gym")).status).toBe(401);
  });
});
