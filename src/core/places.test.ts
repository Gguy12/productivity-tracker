import { describe, expect, it } from "vitest";
import { coordinatesFromText, distanceKm, inWindow, isNear, placesReached } from "./places";

describe("coordinatesFromText", () => {
  it("reads the map centre of a full Google Maps link", () => {
    expect(coordinatesFromText("https://www.google.com/maps/@32.0853,34.7818,15z")).toEqual({ lat: 32.0853, lng: 34.7818 });
  });

  it("prefers the pinned place over the map centre", () => {
    const link = "https://www.google.com/maps/place/Gym/@32.08,34.78,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d32.0861!4d34.7892";
    expect(coordinatesFromText(link)).toEqual({ lat: 32.0861, lng: 34.7892 });
  });

  it("reads a search link with coordinates", () => {
    expect(coordinatesFromText("https://maps.google.com/?q=31.7683,35.2137")).toEqual({ lat: 31.7683, lng: 35.2137 });
    expect(coordinatesFromText("https://www.google.com/maps/search/?api=1&query=-33.86,151.21")).toEqual({ lat: -33.86, lng: 151.21 });
  });

  it("reads plain coordinates copied from Google Maps", () => {
    expect(coordinatesFromText(" 32.0853, 34.7818 ")).toEqual({ lat: 32.0853, lng: 34.7818 });
  });

  it("finds nothing in a link without coordinates or in coordinates off the globe", () => {
    expect(coordinatesFromText("https://www.google.com/maps/place/Some+Gym")).toBeNull();
    expect(coordinatesFromText("95.1, 34.7")).toBeNull();
    expect(coordinatesFromText("")).toBeNull();
  });
});

describe("inWindow", () => {
  it("includes the first hour and stops before the last", () => {
    expect(inWindow(6, { fromHour: 6, toHour: 10 })).toBe(true);
    expect(inWindow(9, { fromHour: 6, toHour: 10 })).toBe(true);
    expect(inWindow(10, { fromHour: 6, toHour: 10 })).toBe(false);
    expect(inWindow(5, { fromHour: 6, toHour: 10 })).toBe(false);
  });

  it("covers the whole day by default", () => {
    expect(inWindow(0, { fromHour: 0, toHour: 24 })).toBe(true);
    expect(inWindow(23, { fromHour: 0, toHour: 24 })).toBe(true);
  });

  it("handles a window past midnight", () => {
    expect(inWindow(23, { fromHour: 22, toHour: 2 })).toBe(true);
    expect(inWindow(1, { fromHour: 22, toHour: 2 })).toBe(true);
    expect(inWindow(12, { fromHour: 22, toHour: 2 })).toBe(false);
  });
});

describe("placesReached", () => {
  it("names only the places within 1 km", () => {
    const home = { label: "Home", lat: 32.0853, lng: 34.7818, fromHour: 0, toHour: 24 };
    const gym = { label: "Gym", lat: 32.2, lng: 34.9, fromHour: 0, toHour: 24 };
    expect(placesReached({ lat: 32.086, lng: 34.782 }, { "weigh-in": home, "missed-workout": gym })).toEqual(["weigh-in"]);
    expect(placesReached({ lat: 32.086, lng: 34.782 }, {})).toEqual([]);
  });
});

describe("distance", () => {
  const telAviv = { lat: 32.0853, lng: 34.7818 };

  it("is zero to the same point", () => {
    expect(distanceKm(telAviv, telAviv)).toBe(0);
  });

  it("matches the known Tel Aviv to Jerusalem distance within a kilometre", () => {
    expect(distanceKm(telAviv, { lat: 31.7683, lng: 35.2137 })).toBeCloseTo(54, -1);
  });

  it("counts a point 900 m away as near and 1.1 km away as not", () => {
    // 0.009 degrees of latitude is about 1 km.
    expect(isNear(telAviv, { lat: telAviv.lat + 0.0081, lng: telAviv.lng })).toBe(true);
    expect(isNear(telAviv, { lat: telAviv.lat + 0.0099, lng: telAviv.lng })).toBe(false);
  });
});
