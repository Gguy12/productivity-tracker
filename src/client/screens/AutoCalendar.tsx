import { useState } from "react";
import { fetchSchedule, saveSchedule, syncCalendarWorkouts, type CalendarSync } from "../api";
import { useRemote } from "../components/useRemote";

function resultText(result: CalendarSync): string {
  switch (result.status) {
    case "done": {
      const parts = [`${result.added} added`, ...(result.removed > 0 ? [`${result.removed} removed`] : []), ...(result.noRoom > 0 ? [`${result.noRoom} with no free time that day`] : [])];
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

/**
 * The owner's one-time yes for adding LiftTrack workouts to Google Calendar without asking each time. The app only
 * adds and removes its own events, never the owner's.
 */
export function AutoCalendar({ onChanged }: { onChanged: () => void }) {
  const { state } = useRemote(fetchSchedule, "calendar setting");
  const [on, setOn] = useState<boolean | null>(null);
  const [note, setNote] = useState<string | null>(null);
  if (state.kind !== "ready") return null;
  const checked = on ?? state.data.calendarAutoAdd;

  const change = async (next: boolean) => {
    setOn(next);
    setNote(null);
    try {
      await saveSchedule({ ...state.data, calendarAutoAdd: next });
      if (!next) return;
      setNote(resultText(await syncCalendarWorkouts()));
      onChanged();
    } catch (error) {
      console.error("Changing automatic calendar adding failed", error);
      setOn(!next);
      setNote("Couldn't save that. Try again.");
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" className="size-5 accent-protocol" checked={checked} onChange={(e) => { void change(e.target.checked); }} />
        Add my LiftTrack workouts to Google Calendar automatically
      </label>
      <p className="text-xs text-muted">Each goes in at the first free time that day, and moves or goes away when LiftTrack changes. Your own events are never touched.</p>
      {note !== null && note !== "" && (
        <p role="status" className="text-sm">
          {note}
        </p>
      )}
    </div>
  );
}
