import { useState } from "react";
import type { Schedule } from "../../core/schedule";
import { fetchSchedule, saveSchedule, syncCalendarWorkouts, type CalendarSync } from "../api";
import { useRemote } from "../components/useRemote";

function resultText(result: CalendarSync): string {
  switch (result.status) {
    case "done": {
      const counts = [
        [result.added, "added"],
        [result.moved, "moved"],
        [result.removed, "removed"],
        [result.noRoom, "with no free time that day"],
      ] as const;
      const parts = counts.filter(([n], i) => i === 0 || n > 0).map(([n, what]) => `${String(n)} ${what}`);
      return `Calendar updated: ${parts.join(", ")}.`;
    }
    case "expired":
      return "Google Calendar needs connecting again.";
    case "not-connected":
      return "Connect Google Calendar first.";
    case "failed":
      return "Couldn't update the calendar. It will try again at the next LiftTrack pull.";
    case "off":
      return "";
  }
}

const pad = (n: number) => String(n).padStart(2, "0");
const toClock = (minute: number | undefined) => (minute === undefined ? "" : `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`);
function fromClock(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/**
 * The owner's one-time yes for adding LiftTrack workouts to Google Calendar without asking each time, and the usual
 * time for each workout. The app only adds, moves and removes its own events, never the owner's.
 */
export function AutoCalendar({ workoutNames, onChanged }: { workoutNames: string[]; onChanged: () => void }) {
  const { state } = useRemote(fetchSchedule, "calendar setting");
  if (state.kind !== "ready") return null;
  return <CalendarSettings initial={state.data} workoutNames={workoutNames} onChanged={onChanged} />;
}

function CalendarSettings({ initial, workoutNames, onChanged }: { initial: Schedule; workoutNames: string[]; onChanged: () => void }) {
  const [settings, setSettings] = useState(initial);
  const [note, setNote] = useState<string | null>(null);

  const save = async (next: Schedule) => {
    const previous = settings;
    setSettings(next);
    setNote(null);
    try {
      await saveSchedule(next);
      if (next.calendarAutoAdd) setNote(resultText(await syncCalendarWorkouts()));
      onChanged();
    } catch (error) {
      console.error("Saving calendar settings failed", error);
      setSettings(previous);
      setNote("Couldn't save that. Try again.");
    }
  };

  const setTime = (workoutName: string, value: string) => {
    const minute = fromClock(value);
    if (value !== "" && minute === null) return;
    const workoutTimes = Object.fromEntries(Object.entries(settings.workoutTimes).filter(([name]) => name !== workoutName));
    void save({ ...settings, workoutTimes: minute === null ? workoutTimes : { ...workoutTimes, [workoutName]: minute } });
  };

  return (
    <div className="flex flex-col gap-3 border-t border-line pt-3">
      <div className="flex flex-col gap-1">
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-5 accent-protocol"
            checked={settings.calendarAutoAdd}
            onChange={(e) => { void save({ ...settings, calendarAutoAdd: e.target.checked }); }}
          />
          Add my LiftTrack workouts to Google Calendar automatically
        </label>
        <p className="text-xs text-muted">
          Each goes in at its usual time below, or the first free time that day. It moves or goes away when LiftTrack or the time changes. Your own events are
          never touched.
        </p>
      </div>
      {workoutNames.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold">Usual times</legend>
          {workoutNames.map((name) => (
            <label key={name} className="flex items-center justify-between gap-3 text-sm">
              {name}
              <input
                type="time"
                step={900}
                aria-label={`Usual time for ${name}`}
                className="min-h-11 rounded-md border border-line bg-surface px-2 font-mono"
                defaultValue={toClock(settings.workoutTimes[name])}
                onBlur={(e) => { if (e.target.value !== toClock(settings.workoutTimes[name])) setTime(name, e.target.value); }}
              />
            </label>
          ))}
          <p className="text-xs text-muted">Leave a time empty for the first free time that day.</p>
        </fieldset>
      )}
      {note !== null && note !== "" && (
        <p role="status" className="text-sm">
          {note}
        </p>
      )}
    </div>
  );
}
