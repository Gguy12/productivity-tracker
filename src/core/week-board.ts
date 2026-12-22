import { z } from "zod";
import { suggestionSchema, workoutSlot, type Suggestion } from "./calendar";
import { addDays, localDateKey, type DateKey } from "./dates";
import { workoutKind } from "./move-advice";
import type { CardioSession } from "./heart";
import type { ScheduledWorkout } from "./signals";

export const boardEventSchema = z.object({
  id: z.string(),
  title: z.string(),
  startUtc: z.iso.datetime(),
  endUtc: z.iso.datetime(),
  /** Added by this app, so the app may also remove it. */
  fromApp: z.boolean(),
});
export type BoardEvent = z.infer<typeof boardEventSchema>;

export const plannedExerciseSchema = z.object({
  name: z.string(),
  sets: z.array(z.object({ reps: z.number().nullable(), weightKg: z.number().nullable() })),
});
export type PlannedExercise = z.infer<typeof plannedExerciseSchema>;

export const boardDaySchema = z.object({
  date: z.string(),
  isToday: z.boolean(),
  planned: z.array(
    z.object({
      workoutName: z.string(),
      status: z.enum(["done", "missed", "planned"]),
      /** What LiftTrack plans for it; empty when LiftTrack hasn't shared the workout's contents. */
      exercises: z.array(plannedExerciseSchema).default([]),
    }),
  ),
  unplannedLifts: z.array(z.string()),
  cardio: z.array(z.object({ sport: z.string(), durationMin: z.number() })),
  /** The whole calendar that day, so a chosen time that clashes can be named. The Plan tab lists only the training. */
  events: z.array(boardEventSchema),
  /** A free time for each planned workout not yet in the calendar, for the owner to confirm. */
  slots: z.array(suggestionSchema),
});
export type BoardDay = z.infer<typeof boardDaySchema>;

export type BoardInput = {
  weekStart: DateKey;
  today: DateKey;
  now: Date;
  timeZone: string;
  scheduled: ScheduledWorkout[];
  /** Planned exercises by workout name. */
  templates: ReadonlyMap<string, PlannedExercise[]>;
  /** The owner's usual start time per workout, in minutes after local midnight. */
  workoutTimes: Readonly<Record<string, number>>;
  liftSessions: { date: DateKey; workoutName: string }[];
  cardio: Pick<CardioSession, "date" | "sport" | "durationSec">[];
  /** Empty when the calendar isn't connected. */
  events: BoardEvent[];
  /** Free times are only offered when they can be added to a connected calendar. */
  calendarConnected: boolean;
};

const WEEK_DAYS = 7;

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The day's training in the calendar: what the app added, and the owner's own events named like a planned workout. */
export function trainingEvents(day: Pick<BoardDay, "events" | "planned">): BoardEvent[] {
  return day.events.filter((e) => e.fromApp || day.planned.some((w) => sameName(e.title, w.workoutName)));
}

/** A workout counts as in the calendar when an event that day has its name or was added by the app. */
function inCalendar(workoutName: string, events: BoardEvent[]): boolean {
  return events.some((e) => e.fromApp || sameName(e.title, workoutName));
}

/** The 7 days of a week, Sunday first: what was planned and done, the calendar, and free times for what isn't in it. */
export function weekBoard(input: BoardInput): BoardDay[] {
  return Array.from({ length: WEEK_DAYS }, (_, i) => {
    const date = addDays(input.weekStart, i);
    const liftsToday = input.liftSessions.filter((s) => s.date === date);
    const planned = input.scheduled.filter((w) => w.date === date);
    const events = input.events.filter((e) => localDateKey(new Date(e.startUtc), input.timeZone) === date).sort((a, b) => a.startUtc.localeCompare(b.startUtc));
    const taken: Suggestion[] = [];
    const slots: Suggestion[] = [];
    if (input.calendarConnected && date >= input.today) {
      for (const w of planned) {
        if (liftsToday.length > 0 || inCalendar(w.workoutName, events)) continue;
        const busy = { now: input.now, timeZone: input.timeZone, busy: input.events };
        const slot = workoutSlot(date, workoutKind(w.workoutName), w.workoutName, input.workoutTimes[w.workoutName], busy, taken);
        if (slot) {
          slots.push(slot);
          taken.push(slot);
        }
      }
    }
    return {
      date,
      isToday: date === input.today,
      planned: planned.map((w) => ({
        workoutName: w.workoutName,
        exercises: input.templates.get(w.workoutName) ?? [],
        status: liftsToday.length > 0 ? ("done" as const) : date < input.today ? ("missed" as const) : ("planned" as const),
      })),
      unplannedLifts: liftsToday.filter((s) => !planned.some((w) => w.workoutName === s.workoutName)).map((s) => s.workoutName),
      cardio: input.cardio.filter((s) => s.date === date).map((s) => ({ sport: s.sport, durationMin: Math.round(s.durationSec / 60) })),
      events,
      slots,
    };
  });
}

/** What the week view loads: the 7 days and whether the calendar could be read. */
export const weekBoardViewSchema = z.object({
  weekStart: z.string(),
  today: z.string(),
  timeZone: z.string(),
  calendar: z.enum(["connected", "not-connected", "expired", "failed"]),
  days: z.array(boardDaySchema),
});
export type WeekBoardView = z.infer<typeof weekBoardViewSchema>;
