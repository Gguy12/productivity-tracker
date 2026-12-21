import { useState } from "react";
import { WEEKDAYS, type Weekday } from "../../core/dates";
import { UPDATE_GAPS_HOURS, type Schedule } from "../../core/schedule";
import { fetchSchedule, saveSchedule } from "../api";
import { RemoteStatus, useRemote } from "../components/useRemote";
import { CARD } from "../styles";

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
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm text-muted">The app also updates each time you open it. Garmin syncs from your PC while it's on.</p>
      {gap("Pull LiftTrack every", schedule.liftTrackEveryHours, (liftTrackEveryHours) => { set({ liftTrackEveryHours }); })}
      {gap("Sync Garmin every", schedule.garminEveryHours, (garminEveryHours) => { set({ garminEveryHours }); })}
      <Row label="Weigh-in reminder">{hour("Weigh-in reminder at", times["weigh-in"].hour, (h) => { setTime("weigh-in", { hour: h }); })}</Row>
      <Row label="Missed workout reminder">{hour("Missed workout reminder at", times["missed-workout"].hour, (h) => { setTime("missed-workout", { hour: h }); })}</Row>
      <Row label="Wrap-Up reminder">
        {day("Wrap-Up reminder day", times["week-end"].weekday, (d) => { setTime("week-end", { ...times["week-end"], weekday: d }); })}
        {hour("Wrap-Up reminder at", times["week-end"].hour, (h) => { setTime("week-end", { ...times["week-end"], hour: h }); })}
      </Row>
      <Row label="Kickoff reminder">
        {day("Kickoff reminder day", times["week-start"].weekday, (d) => { setTime("week-start", { ...times["week-start"], weekday: d }); })}
        {hour("Kickoff reminder at", times["week-start"].hour, (h) => { setTime("week-start", { ...times["week-start"], hour: h }); })}
      </Row>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 text-sm">
      <span>{label}</span>
      <span className="flex gap-2">{children}</span>
    </div>
  );
}
