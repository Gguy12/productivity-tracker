import { Hono } from "hono";
import type { Bindings } from "../app";
import { searchPlaces } from "../places/nominatim";

const MAX_QUERY_LENGTH = 200;

/** Place search for the map picker, so the browser never talks to the search service itself. */
export function placeRoutes({ fetch: fetcher }: { fetch: typeof fetch }) {
  const routes = new Hono<{ Bindings: Bindings }>();

  routes.get("/places/search", async (c) => {
    const query = (c.req.query("q") ?? "").trim();
    if (query === "" || query.length > MAX_QUERY_LENGTH) return c.json({ error: `Send q, 1 to ${MAX_QUERY_LENGTH} characters` }, 400);
    const result = await searchPlaces(fetcher, query);
    if (result.kind === "busy") return c.json({ error: "Too many searches. Wait a second and try again." }, 429);
    if (result.kind === "failed") return c.json({ error: "Place search isn't working right now" }, 502);
    return c.json({ places: result.places });
  });

  return routes;
}
