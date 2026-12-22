import { useCallback, useState } from "react";
import { clashingEvents, describeSlot, zonedTimeToUtc, type Suggestion } from "../../core/calendar";
import { addDays } from "../../core/dates";
import { trainingEvents, type BoardDay, type BoardEvent, type PlannedExercise, type WeekBoardView } from "../../core/week-board";
import { addCalendarEvent, fetchWeekBoard, removeCalendarEvent } from "../api";
import { Card } from "../components/Card";
import { AutoCalendar } from "./AutoCalendar";
import { RemoteStatus, useRemote } from "../components/useRemote";
import { formatWeekday } from "../format";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "../styles";

const CONNECT_URL = "/api/v1/auth/google/calendar";
const STATUS_TEXT = { done: "done", missed: "missed", planned: "planned" } as const;
const STATUS_MARK = { done: "✓", missed: "✗", planned: "○" } as const;
const SPORT_NAMES: Record<string, string> = { RUN: "Run", SWIM: "Swim" };

/** "3 sets · 8, 8, 7 reps · 10 kg": what LiftTrack plans, with a set that has no rep target shown as "–". */
function setsText(sets: PlannedExercise["sets"]): string {
  const parts = [`${String(sets.length)} ${sets.length === 1 ? "set" : "sets"}`];
  if (sets.some((s) => s.reps !== null)) parts.push(`${sets.map((s) => (s.reps === null ? "–" : String(s.reps))).join(", ")} reps`);
  const weights = [...new Set(sets.flatMap((s) => (s.weightKg === null || s.weightKg === 0 ? [] : [s.weightKg])))].sort((a, b) => a - b);
  if (weights.length === 1) parts.push(`${String(weights[0])} kg`);
  if (weights.length > 1) parts.push(`${String(weights[0])}–${String(weights.at(-1))} kg`);
  return parts.join(" · ");
}

const time = (iso: string, timeZone: string) => new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** The 7 days of a week, Sunday first: the training plan, what was done and when it is in the calendar, one day open at a time. */
export function WeekBoard() {
  const [weekStart, setWeekStart] = useState<string | null>(null);
  const load = useCallback(() => fetchWeekBoard(weekStart), [weekStart]);
  const { state, reload } = useRemote(load, "week");
  const [openDate, setOpenDate] = useState<string | null>(null);

  if (state.kind !== "ready") return <RemoteStatus state={state} what="week" onRetry={reload} />;
  const view = state.data;
  const open = view.days.find((d) => d.date === openDate) ?? view.days.find((d) => d.isToday) ?? view.days[0];
  const thisWeek = weekStart === null;
  const switchWeek = (next: string | null) => {
    setWeekStart(next);
    setOpenDate(null);
  };

  return (
    <Card id="board-heading" domain="Plan" title={`${formatWeekday(view.weekStart)} to ${formatWeekday(addDays(view.weekStart, 6))}`} domainClass="text-protocol">
      <div className="flex gap-2">
        <button type="button" aria-pressed={thisWeek} className={SECONDARY_BUTTON} onClick={() => { switchWeek(null); }}>
          This week
        </button>
        <button
          type="button"
          aria-pressed={!thisWeek}
          className={SECONDARY_BUTTON}
          onClick={() => { switchWeek(addDays(thisWeek ? view.weekStart : view.today, thisWeek ? 7 : 0)); }}
        >
          Next week
        </button>
      </div>
      <div role="group" aria-label="Days" className="grid grid-cols-7 gap-1">
        {view.days.map((day) => (
          <DayButton key={day.date} day={day} open={day === open} onOpen={() => { setOpenDate(day.date); }} />
        ))}
      </div>
      {open && <DayDetail key={open.date} day={open} view={view} onChanged={reload} />}
      {view.calendar === "connected" ? <AutoCalendar workoutNames={workoutNames(view)} onChanged={reload} /> : <CalendarNote status={view.calendar} />}
    </Card>
  );
}

const workoutNames = (view: WeekBoardView) => [...new Set(view.days.flatMap((d) => d.planned.map((w) => w.workoutName)))].sort();

function DayButton({ day, open, onOpen }: { day: BoardDay; open: boolean; onOpen: () => void }) {
  const [weekday = "", rest = ""] = formatWeekday(day.date).split(", ");
  return (
    <button
      type="button"
      aria-pressed={open}
      onClick={onOpen}
      className={`flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-md border text-xs focus-visible:outline-2 focus-visible:outline-text ${
        open ? "border-protocol bg-protocol/15 font-semibold" : "border-line text-muted hover:text-text"
      } ${day.isToday ? "ring-1 ring-protocol" : ""}`}
    >
      <span>{weekday}</span>
      <span className="font-mono tabular-nums">{rest.replace(/^\D+/, "")}</span>
      <span aria-hidden="true" className="font-mono">
        {day.planned.map((w) => STATUS_MARK[w.status]).join("") || (day.cardio.length + day.unplannedLifts.length > 0 ? "✓" : "·")}
      </span>
    </button>
  );
}

function DayDetail({ day, view, onChanged }: { day: BoardDay; view: WeekBoardView; onChanged: () => void }) {
  const id = `day-${day.date}`;
  const training = trainingEvents(day);
  const nothing = day.planned.length + day.unplannedLifts.length + day.cardio.length + training.length === 0;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 rounded-md border border-line p-3 text-sm">
      <h3 id={id} className="font-semibold">
        {formatWeekday(day.date)}
        {day.isToday && <span className="text-muted"> · today</span>}
      </h3>
      {nothing && <p className="text-muted">Nothing planned or logged.</p>}
      {(day.planned.length > 0 || day.unplannedLifts.length > 0 || day.cardio.length > 0) && (
        <ul className="flex flex-col gap-1">
          {day.planned.map((w) => (
            <li key={w.workoutName}>
              <span aria-hidden="true" className="mr-2 font-mono">{STATUS_MARK[w.status]}</span>
              {w.workoutName}: {STATUS_TEXT[w.status]}
              {w.exercises.length > 0 && (
                <ul aria-label={`${w.workoutName} exercises`} className="mt-1 ml-6 flex flex-col gap-0.5 text-xs">
                  {w.exercises.map((exercise, i) => (
                    <li key={`${exercise.name}-${String(i)}`}>
                      {exercise.name} <span className="text-muted">{setsText(exercise.sets)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
          {day.unplannedLifts.map((name) => <li key={name}>✓ {name}: done, not planned</li>)}
          {day.cardio.map((c, i) => <li key={`${c.sport}-${String(i)}`}>✓ {SPORT_NAMES[c.sport] ?? c.sport}, {c.durationMin} min</li>)}
        </ul>
      )}
      {training.length > 0 && (
        <ul aria-label="Calendar" className="flex flex-col gap-2 border-t border-line pt-2">
          {training.map((event) => <EventRow key={event.id || event.startUtc} event={event} timeZone={view.timeZone} onRemoved={onChanged} />)}
        </ul>
      )}
      {day.slots.map((slot) => <AddSlot key={slot.startUtc} suggested={slot} events={day.events} timeZone={view.timeZone} onAdded={onChanged} />)}
    </section>
  );
}

type Action = { kind: "idle" | "confirming" | "working" } | { kind: "error"; message: string };

function EventRow({ event, timeZone, onRemoved }: { event: BoardEvent; timeZone: string; onRemoved: () => void }) {
  const [action, setAction] = useState<Action>({ kind: "idle" });
  const remove = async () => {
    setAction({ kind: "working" });
    const result = await removeCalendarEvent(event.id);
    if ("error" in result) setAction({ kind: "error", message: result.error });
    else onRemoved();
  };
  return (
    <li className="flex flex-col gap-1">
      <span>
        <span className="font-mono text-muted tabular-nums">{time(event.startUtc, timeZone)}–{time(event.endUtc, timeZone)}</span> {event.title}
      </span>
      {event.fromApp && action.kind === "idle" && (
        <button type="button" className={`self-start ${SECONDARY_BUTTON}`} aria-label={`Remove ${event.title} from calendar`} onClick={() => { setAction({ kind: "confirming" }); }}>
          Remove
        </button>
      )}
      {(action.kind === "confirming" || action.kind === "working") && (
        <Confirm
          question={`Remove “${event.title}” on ${describeSlot(event, timeZone)} from your Google Calendar?`}
          yes={action.kind === "working" ? "Removing…" : "Remove this event"}
          busy={action.kind === "working"}
          onYes={() => void remove()}
          onNo={() => { setAction({ kind: "idle" }); }}
        />
      )}
      {action.kind === "error" && <p role="alert" className="text-bad">{action.message}</p>}
    </li>
  );
}

/** A suggested time the owner can change before confirming; a time that clashes with an event says so. */
function AddSlot({ suggested, events, timeZone, onAdded }: { suggested: Suggestion; events: BoardEvent[]; timeZone: string; onAdded: () => void }) {
  const [action, setAction] = useState<Action>({ kind: "idle" });
  const [slot, setSlot] = useState(suggested);
  const clashes = clashingEvents(slot, events);
  const pickTime = (value: string) => {
    const [hour, minute] = value.split(":").map(Number);
    if (hour === undefined || minute === undefined || Number.isNaN(hour) || Number.isNaN(minute)) return;
    const start = zonedTimeToUtc(slot.date, hour * 60 + minute, timeZone);
    const lengthMs = Date.parse(suggested.endUtc) - Date.parse(suggested.startUtc);
    setSlot({ ...slot, startUtc: start.toISOString(), endUtc: new Date(start.getTime() + lengthMs).toISOString() });
  };
  const add = async () => {
    setAction({ kind: "working" });
    const result = await addCalendarEvent(slot);
    if ("error" in result) setAction({ kind: "error", message: result.error });
    else onAdded();
  };
  return (
    <div className="flex flex-col gap-2">
      {action.kind === "idle" && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="time"
            step={900}
            aria-label={`Time for ${slot.title}`}
            className="min-h-11 rounded-md border border-line bg-surface px-2 font-mono"
            value={time(slot.startUtc, timeZone)}
            onChange={(e) => { pickTime(e.target.value); }}
          />
          <button type="button" className={SECONDARY_BUTTON} aria-label={`Add ${slot.title} to calendar`} onClick={() => { setAction({ kind: "confirming" }); }}>
            Add {slot.title} to calendar
          </button>
        </div>
      )}
      {clashes.length > 0 && action.kind !== "error" && (
        <p className="text-sm text-warning">Clashes with {clashes.map((e) => e.title).join(", ")}.</p>
      )}
      {(action.kind === "confirming" || action.kind === "working") && (
        <Confirm
          question={`Add “${slot.title}” on ${describeSlot(slot, timeZone)} to your main Google Calendar?`}
          yes={action.kind === "working" ? "Adding…" : "Add this event"}
          busy={action.kind === "working"}
          onYes={() => void add()}
          onNo={() => { setAction({ kind: "idle" }); }}
        />
      )}
      {action.kind === "error" && <p role="alert" className="text-bad">{action.message}</p>}
    </div>
  );
}

function Confirm({ question, yes, busy, onYes, onNo }: { question: string; yes: string; busy: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <div className="flex flex-col gap-2 rounded-md border border-protocol/40 bg-protocol/10 p-3">
      <p>{question}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} className={PRIMARY_BUTTON} onClick={onYes}>
          {yes}
        </button>
        <button type="button" disabled={busy} className={SECONDARY_BUTTON} onClick={onNo}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function CalendarNote({ status }: { status: Exclude<WeekBoardView["calendar"], "connected"> }) {
  if (status === "failed") return <p className="text-sm text-muted">Google Calendar didn't answer, so workout times are missing here.</p>;
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="text-muted">{status === "expired" ? "Calendar access expired." : "Connect Google Calendar to add workouts to it at free times."}</p>
      <a href={CONNECT_URL} className={`self-start ${PRIMARY_BUTTON}`}>
        Connect Google Calendar
      </a>
    </div>
  );
}
