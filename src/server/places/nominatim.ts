import { z } from "zod";
import { coordinatesSchema, type Coordinates } from "../../core/places";

// OpenStreetMap's free place search. Its rules: a real User-Agent, at most one search a second, no search-as-you-type.
const SEARCH_URL = "https://nominatim.openstreetmap.org/search";
const USER_AGENT = "productivity-tracker (self-hosted personal app; github.com/Gguy12/productivity-tracker)";
const MAX_RESULTS = 5;

const resultSchema = z.object({ lat: z.coerce.number(), lon: z.coerce.number(), display_name: z.string(), name: z.string().optional() });

export type FoundPlace = Coordinates & { name: string; address: string };
export type PlaceSearch = { kind: "found"; places: FoundPlace[] } | { kind: "busy" } | { kind: "failed" };

export async function searchPlaces(fetcher: typeof fetch, query: string): Promise<PlaceSearch> {
  const url = `${SEARCH_URL}?${new URLSearchParams({ format: "jsonv2", q: query, limit: String(MAX_RESULTS) }).toString()}`;
  const response = await fetcher(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
  if (response.status === 429) return { kind: "busy" };
  if (!response.ok) {
    console.error(`Place search failed with status ${response.status}`);
    return { kind: "failed" };
  }
  const parsed = z.array(resultSchema).safeParse(await response.json().catch(() => null));
  if (!parsed.success) {
    console.error("Place search answered in an unexpected format");
    return { kind: "failed" };
  }
  const places = parsed.data.flatMap((r) => {
    const at = coordinatesSchema.safeParse({ lat: r.lat, lng: r.lon });
    if (!at.success) return [];
    return [{ ...at.data, name: r.name?.trim() || (r.display_name.split(",")[0] ?? r.display_name), address: r.display_name }];
  });
  return { kind: "found", places };
}
