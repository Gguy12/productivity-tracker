import { z } from "zod";

export const coordinatesSchema = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
export type Coordinates = z.infer<typeof coordinatesSchema>;

/**
 * A place picked on the map, for reminders that come on arriving there instead of at an hour. The reminder only comes
 * between fromHour and toHour (local, toHour not included); a window that passes midnight, like 22 to 6, works too.
 */
export const placeSchema = coordinatesSchema.extend({
  label: z.string().max(80),
  fromHour: z.number().int().min(0).max(23).default(0),
  toHour: z.number().int().min(1).max(24).default(24),
});
export type Place = z.infer<typeof placeSchema>;

/** Reminders come within this distance of their place. */
export const NEAR_KM = 1;

const NUMBER = String.raw`(-?\d{1,3}(?:\.\d+)?)`;
// Most specific first: a pinned place (!3d…!4d…), then a search (?q= or query=), then the map centre (@…), then bare text.
const PATTERNS = [
  new RegExp(String.raw`!3d${NUMBER}!4d${NUMBER}`),
  new RegExp(String.raw`[?&](?:q|query|ll|destination)=${NUMBER},\s*${NUMBER}`),
  new RegExp(String.raw`@${NUMBER},${NUMBER}`),
  new RegExp(String.raw`^\s*${NUMBER},\s*${NUMBER}\s*$`),
];

/** The coordinates in a Google Maps link, or in "lat, lng" text copied from Google Maps; null when there are none. */
export function coordinatesFromText(text: string): Coordinates | null {
  for (const pattern of PATTERNS) {
    const match = pattern.exec(text);
    if (!match) continue;
    const parsed = coordinatesSchema.safeParse({ lat: Number(match[1]), lng: Number(match[2]) });
    return parsed.success ? parsed.data : null;
  }
  return null;
}

const EARTH_RADIUS_KM = 6371;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle distance (haversine). */
export function distanceKm(a: Coordinates, b: Coordinates): number {
  const dLat = radians(b.lat - a.lat);
  const dLng = radians(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

export function isNear(here: Coordinates, place: Coordinates): boolean {
  return distanceKm(here, place) <= NEAR_KM;
}

/** Whether a local hour falls in a place's window. */
export function inWindow(hour: number, { fromHour, toHour }: Pick<Place, "fromHour" | "toHour">): boolean {
  return fromHour < toHour ? hour >= fromHour && hour < toHour : hour >= fromHour || hour < toHour;
}

/** The keys of the places within reach of here. */
export function placesReached<K extends string>(here: Coordinates, places: { [key in K]?: Place | undefined }): K[] {
  return (Object.entries(places) as [K, Place | undefined][]).filter(([, place]) => place !== undefined && isNear(here, place)).map(([key]) => key);
}
