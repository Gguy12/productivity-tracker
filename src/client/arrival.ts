import { useEffect } from "react";
import { localDateKey } from "../core/dates";
import { placesReached } from "../core/places";
import type { ReminderKind } from "../core/reminders";
import type { ReminderPlaces } from "../core/schedule";
import { fetchSchedule, reportArrival } from "./api";

const reportedKey = (kind: ReminderKind) => `arrived:${kind}`;

/** Which of the reached places haven't been reported yet today, remembering the ones reported now. */
export function newArrivals(reached: ReminderKind[], today: string, storage: Storage): ReminderKind[] {
  const fresh = reached.filter((kind) => storage.getItem(reportedKey(kind)) !== today);
  for (const kind of fresh) storage.setItem(reportedKey(kind), today);
  return fresh;
}

/**
 * While the app is open, watches the phone's position and reports arriving within 1 km of a reminder's place.
 * A web app can't watch position in the background, so this only works with the app open; the position never
 * leaves the phone, only which reminder's place was reached.
 */
export function useArrivalReminders(): void {
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    let watchId: number | null = null;
    let stopped = false;
    const watch = (places: ReminderPlaces) => {
      watchId = navigator.geolocation.watchPosition(
        (position) => {
          const here = { lat: position.coords.latitude, lng: position.coords.longitude };
          const today = localDateKey(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone);
          for (const kind of newArrivals(placesReached(here, places), today, localStorage)) {
            reportArrival(kind).catch((error: unknown) => {
              console.error("Reporting an arrival failed", error);
              localStorage.removeItem(reportedKey(kind));
            });
          }
        },
        (error) => {
          console.error("Watching position for place reminders failed", error.message);
        },
        { maximumAge: 60_000 },
      );
    };
    fetchSchedule()
      .then((schedule) => {
        if (!stopped && Object.values(schedule.reminderPlaces).some((place) => place !== undefined)) watch(schedule.reminderPlaces);
      })
      .catch((error: unknown) => {
        console.error("Loading reminder places failed", error);
      });
    return () => {
      stopped = true;
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    };
  }, []);
}
