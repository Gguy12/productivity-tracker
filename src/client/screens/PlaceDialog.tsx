import { lazy, Suspense, useEffect, useId, useState } from "react";
import { coordinatesFromText, NEAR_KM, type Coordinates } from "../../core/places";
import { searchPlaces, type FoundPlace } from "../api";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "../styles";

// The map library is large and only needed here, so it loads when the dialog opens.
const LeafletMap = lazy(() => import("../components/LeafletMap"));

export type PickedPlace = Coordinates & { label: string };

const INPUT = "min-h-11 min-w-0 flex-1 rounded-md border border-line bg-bg px-3 text-sm text-text focus-visible:outline-2 focus-visible:outline-text";
const coordinatesLabel = ({ lat, lng }: Coordinates) => `${lat.toFixed(4)}, ${lng.toFixed(4)}`;

/** A pop-up map to pick a reminder's place: search by name, tap the map, or use where the phone is now. */
export function PlaceDialog({ title, start, onPick, onClose }: { title: string; start: PickedPlace | null; onPick: (place: PickedPlace) => void; onClose: () => void }) {
  const titleId = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<FoundPlace[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [center, setCenter] = useState<Coordinates | null>(start);
  const [picked, setPicked] = useState<PickedPlace | null>(start);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  // With location already allowed, the map opens around the phone instead of the whole world; nothing is picked yet.
  useEffect(() => {
    if (start !== null || !("geolocation" in navigator) || !("permissions" in navigator)) return;
    navigator.permissions
      .query({ name: "geolocation" })
      .then((status) => {
        if (status.state !== "granted") return;
        navigator.geolocation.getCurrentPosition((position) => {
          setCenter((current) => current ?? { lat: position.coords.latitude, lng: position.coords.longitude });
        });
      })
      .catch((error: unknown) => {
        console.error("Checking location permission failed", error);
      });
  }, [start]);

  const choose = (place: PickedPlace) => {
    setPicked(place);
    setCenter(place);
  };

  const search = async () => {
    setMessage(null);
    // A pasted link or "lat, lng" goes straight to that spot.
    const typed = coordinatesFromText(query);
    if (typed !== null) {
      choose({ label: "the pinned place", ...typed });
      return;
    }
    const found = await searchPlaces(query);
    if ("error" in found) {
      setMessage(found.error);
      return;
    }
    setResults(found);
    if (found.length === 0) setMessage("Nothing found. Try another name, or tap the map.");
  };

  const useHere = () => {
    navigator.geolocation.getCurrentPosition(
      (position) => { choose({ label: "where you were", lat: position.coords.latitude, lng: position.coords.longitude }); },
      () => { setMessage("Couldn't get your location. Allow location for this app, or search instead."); },
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-bg/80 sm:items-center">
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="flex max-h-dvh w-full max-w-xl flex-col gap-3 overflow-y-auto rounded-md border border-line bg-surface p-5">
        <h2 id={titleId} className="text-sm font-bold tracking-wide uppercase">
          <span className="text-protocol">Place</span> · {title}
        </h2>
        <form
          role="search"
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void search();
          }}
        >
          <input
            aria-label="Search for a place"
            placeholder="Gym name, address, or a maps link"
            className={INPUT}
            value={query}
            maxLength={200}
            // The dialog exists to pick a place, so typing starts at once.
            autoFocus
            onChange={(event) => { setQuery(event.target.value); }}
          />
          <button type="submit" className={SECONDARY_BUTTON} disabled={query.trim() === ""}>
            Search
          </button>
        </form>
        {results.length > 0 && (
          <ul aria-label="Search results" className="flex flex-col gap-1">
            {results.map((place) => (
              <li key={`${place.lat},${place.lng}`}>
                <button
                  type="button"
                  className="w-full rounded-md border border-line px-3 py-2 text-left text-sm hover:border-protocol focus-visible:outline-2 focus-visible:outline-text"
                  onClick={() => { choose({ label: place.name, lat: place.lat, lng: place.lng }); }}
                >
                  <span className="block">{place.name}</span>
                  <span className="block text-xs text-muted">{place.address}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <Suspense fallback={<p className="text-sm text-muted">Loading map…</p>}>
          <LeafletMap center={center} picked={picked} radiusKm={NEAR_KM} onPick={(at) => { setPicked({ label: "the pinned place", ...at }); }} />
        </Suspense>
        {"geolocation" in navigator && (
          <button type="button" className={`self-start ${SECONDARY_BUTTON}`} onClick={useHere}>
            Use where I am now
          </button>
        )}
        {message !== null && (
          <p role="alert" className="text-sm text-bad">
            {message}
          </p>
        )}
        <p className="text-sm" aria-live="polite">
          {picked === null ? (
            <span className="text-muted">Search, or tap the map to drop a pin.</span>
          ) : (
            <>
              Within {NEAR_KM} km of {picked.label} <span className="font-mono text-muted tabular-nums">({coordinatesLabel(picked)})</span>
            </>
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`${PRIMARY_BUTTON} disabled:opacity-40`} disabled={picked === null} onClick={() => { if (picked !== null) onPick(picked); }}>
            Use this place
          </button>
          <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
