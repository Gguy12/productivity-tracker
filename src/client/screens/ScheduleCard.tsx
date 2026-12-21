import { useCallback, useState, type ReactNode } from "react";
import { WEEKDAYS, type Weekday } from "../../core/dates";
import { NEAR_KM, type Coordinates, type Place } from "../../core/places";
import { UPDATE_GAPS_HOURS, type ReminderPlaces, type Schedule } from "../../core/schedule";
import { fetchSchedule, saveSchedule } from "../api";
import { RemoteStatus, useRemote } from "../components/useRemote";
import { Chip } from "../components/fields";
import { PlaceDialog } from "./PlaceDialog";
import { CARD, SECONDARY_BUTTON } from "../styles";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
const gapLabel = (hours: number) => (hours === 1 ? "hour" : hours === 24 ? "day" : `${hours} hours`);
const dayLabel = (day: Weekday) => day.charAt(0).toUpperCase() + day.slice(1);
const SELECT = "min-h-11 rounded-md border border-line bg-bg px-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-text";

/** How often LiftTrack and Garmin update, and when each reminder comes, in the owner's local time. */
export function ScheduleCard() {
  const { state, reload } = useRemote(fetchSchedule, "update times");
  const [edited, setEdited] = useState<Schedule | null>(null);

  const change = (current: Schedule, next: Schedule) => {
    setEdited(next);
    saveSchedule(next).catch((error: unknown) => {
      console.error("Saving update times failed", error);
      setEdited(current);
    });
  };

  return (
    <section aria-labelledby="schedule-heading" className={CARD}>
      <h2 id="schedule-heading" className="text-sm font-bold tracking-wide uppercase">
        <span className="text-protocol">Habits</span> · Update times
      </h2>
      {state.kind !== "ready" ? (
        <RemoteStatus state={state} what="update times" onRetry={reload} />
      ) : (
        <ScheduleFields schedule={edited ?? state.data} onChange={change} />
      )}
    </section>
  );
}

function ScheduleFields({ schedule, onChange }: { schedule: Schedule; onChange: (current: Schedule, next: Schedule) => void }) {
  const set = (patch: Partial<Schedule>) => {
    onChange(schedule, { ...schedule, ...patch });
  };
  const setTime = <K extends keyof Schedule["reminderTimes"]>(kind: K, time: Schedule["reminderTimes"][K]) => {
    set({ reminderTimes: { ...schedule.reminderTimes, [kind]: time } });
  };
  const gap = (label: string, value: number, pick: (hours: Schedule["liftTrackEveryHours"]) => void) => (
    <Row label={label}>
      <select aria-label={label} className={SELECT} value={String(value)} onChange={(e) => { pick(Number(e.target.value) as Schedule["liftTrackEveryHours"]); }}>
        {UPDATE_GAPS_HOURS.map((hours) => <option key={hours} value={hours}>{gapLabel(hours)}</option>)}
      </select>
    </Row>
  );
  const hour = (label: string, value: number, pick: (hour: number) => void) => (
    <select aria-label={label} className={SELECT} value={String(value)} onChange={(e) => { pick(Number(e.target.value)); }}>
      {HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
    </select>
  );
  const day = (label: string, value: Weekday, pick: (day: Weekday) => void) => (
    <select aria-label={label} className={SELECT} value={value} onChange={(e) => { pick(e.target.value as Weekday); }}>
      {WEEKDAYS.map((d) => <option key={d} value={d}>{dayLabel(d)}</option>)}
    </select>
  );
  const times = schedule.reminderTimes;
  const places = schedule.reminderPlaces;
  const setPlace = (kind: keyof ReminderPlaces, place: Place | undefined) => {
    const others = Object.fromEntries(Object.entries(places).filter(([key]) => key !== kind)) as ReminderPlaces;
    set({ reminderPlaces: place === undefined ? others : { ...others, [kind]: place } });
  };
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm text-muted">
        The app also updates each time you open it. Garmin syncs from your PC while it's on. A reminder can come on arriving within{" "}
        {NEAR_KM} km of a place, between hours you choose, instead of at an hour. That works while the app is open on your phone.
      </p>
      {gap("Pull LiftTrack every", schedule.liftTrackEveryHours, (liftTrackEveryHours) => { set({ liftTrackEveryHours }); })}
      {gap("Sync Garmin every", schedule.garminEveryHours, (garminEveryHours) => { set({ garminEveryHours }); })}
      <ReminderRow label="Weigh-in reminder" place={places["weigh-in"]} onPlace={(p) => { setPlace("weigh-in", p); }}>
        {places["weigh-in"] === undefined && hour("Weigh-in reminder at", times["weigh-in"].hour, (h) => { setTime("weigh-in", { hour: h }); })}
      </ReminderRow>
      <ReminderRow label="Missed workout reminder" place={places["missed-workout"]} onPlace={(p) => { setPlace("missed-workout", p); }}>
        {places["missed-workout"] === undefined &&
          hour("Missed workout reminder at", times["missed-workout"].hour, (h) => { setTime("missed-workout", { hour: h }); })}
      </ReminderRow>
      <ReminderRow label="Wrap-Up reminder" place={places["week-end"]} onPlace={(p) => { setPlace("week-end", p); }}>
        {day("Wrap-Up reminder day", times["week-end"].weekday, (d) => { setTime("week-end", { ...times["week-end"], weekday: d }); })}
        {places["week-end"] === undefined &&
          hour("Wrap-Up reminder at", times["week-end"].hour, (h) => { setTime("week-end", { ...times["week-end"], hour: h }); })}
      </ReminderRow>
      <ReminderRow label="Kickoff reminder" place={places["week-start"]} onPlace={(p) => { setPlace("week-start", p); }}>
        {day("Kickoff reminder day", times["week-start"].weekday, (d) => { setTime("week-start", { ...times["week-start"], weekday: d }); })}
        {places["week-start"] === undefined &&
          hour("Kickoff reminder at", times["week-start"].hour, (h) => { setTime("week-start", { ...times["week-start"], hour: h }); })}
      </ReminderRow>
    </div>
  );
}

const coordinatesLabel = ({ lat, lng }: Coordinates) => `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
const UNTIL_HOURS = Array.from({ length: 24 }, (_, i) => i + 1);

/** One reminder: its day or hour, or, instead of the hour, a place to arrive at between two hours. */
function ReminderRow({ label, place, onPlace, children }: { label: string; place: Place | undefined; onPlace: (place: Place | undefined) => void; children: ReactNode }) {
  const [byPlace, setByPlace] = useState(place !== undefined);
  const [mapOpen, setMapOpen] = useState(false);
  const closeMap = useCallback(() => { setMapOpen(false); }, []);
  // A new place keeps the hours already chosen.
  const hours = place ?? { fromHour: 0, toHour: 24 };
  return (
    <div className="flex flex-col gap-2 border-t border-line py-2">
      <Row label={label}>{children}</Row>
      <div role="group" aria-label={`${label} comes`} className="flex flex-wrap gap-2">
        <Chip label="At a time" pressed={!byPlace} onToggle={() => { setByPlace(false); onPlace(undefined); }} />
        <Chip label="Near a place" pressed={byPlace} onToggle={() => { setByPlace(true); if (place === undefined) setMapOpen(true); }} />
      </div>
      {byPlace && (
        <div className="flex flex-col gap-2">
          {place === undefined ? (
            <p className="text-sm text-muted">No place picked yet.</p>
          ) : (
            <>
              <p className="text-sm">
                Within {NEAR_KM} km of {place.label} <span className="font-mono text-muted tabular-nums">({coordinatesLabel(place)})</span>
              </p>
              <Row label="Only between">
                <select aria-label={`${label} from`} className={SELECT} value={String(place.fromHour)} onChange={(e) => { onPlace({ ...place, fromHour: Number(e.target.value) }); }}>
                  {HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
                </select>
                <select aria-label={`${label} until`} className={SELECT} value={String(place.toHour)} onChange={(e) => { onPlace({ ...place, toHour: Number(e.target.value) }); }}>
                  {UNTIL_HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
                </select>
              </Row>
            </>
          )}
          <button type="button" className={`self-start ${SECONDARY_BUTTON}`} onClick={() => { setMapOpen(true); }}>
            {place === undefined ? "Pick on map" : "Change place"}
          </button>
        </div>
      )}
      {mapOpen && (
        <PlaceDialog
          title={label}
          start={place ?? null}
          onClose={closeMap}
          onPick={(picked) => {
            onPlace({ fromHour: hours.fromHour, toHour: hours.toHour, ...picked });
            setMapOpen(false);
          }}
        />
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 text-sm">
      <span>{label}</span>
      <span className="flex gap-2">{children}</span>
    </div>
  );
}
