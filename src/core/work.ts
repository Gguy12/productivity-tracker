import { z } from "zod";

/** A deep work session is one 3-hour block. */
export const DEEP_WORK_SEC = 3 * 60 * 60;
/** Shallow tasks are short: cleaning, cooking, errands. */
export const SHALLOW_MINUTES = [15, 30, 45, 60] as const;
export const WORK_KINDS = ["deep", "shallow"] as const;
export type WorkKind = (typeof WORK_KINDS)[number];

export const MAX_DEEP_SESSIONS = 14;
export const MAX_SHALLOW_TASKS = 20;

const titleSchema = z.string().max(120);
// Plan items keep an id, so a session stays tied to its item when others are removed or reordered.
const itemIdSchema = z.string().min(1).max(40);

export const workPlanSchema = z.object({
  deepGoal: z.string().max(200),
  deepSessions: z.array(z.object({ id: itemIdSchema, title: titleSchema })).max(MAX_DEEP_SESSIONS),
  shallowTasks: z
    .array(z.object({ id: itemIdSchema, title: titleSchema, durationMin: z.union(SHALLOW_MINUTES.map((m) => z.literal(m))) }))
    .max(MAX_SHALLOW_TASKS),
});
export type WorkPlan = z.infer<typeof workPlanSchema>;
export const EMPTY_WORK_PLAN: WorkPlan = { deepGoal: "", deepSessions: [], shallowTasks: [] };

export const OUTPUTS = ["all", "some", "none"] as const;
export const CHALLENGES = ["too-easy", "right", "too-hard"] as const;

// The deep work review asks what research ties to good focus: how deep the focus felt, how often attention broke,
// whether the phone was out of reach, whether the task matched skill (flow), energy left, and the next step written
// down so the work can be picked up again without leftover attention.
export const deepReviewSchema = z.object({
  kind: z.literal("deep"),
  focusScore: z.number().int().min(1).max(5),
  output: z.enum(OUTPUTS),
  distractions: z.number().int().min(0).max(50),
  phoneAway: z.boolean(),
  challenge: z.enum(CHALLENGES),
  energyScore: z.number().int().min(1).max(5),
  nextStep: z.string().max(200),
});
export const shallowReviewSchema = z.object({
  kind: z.literal("shallow"),
  output: z.enum(OUTPUTS),
  note: z.string().max(200),
});
export const sessionReviewSchema = z.discriminatedUnion("kind", [deepReviewSchema, shallowReviewSchema]);
export type DeepReview = z.infer<typeof deepReviewSchema>;
export type SessionReview = z.infer<typeof sessionReviewSchema>;

export const workSessionSchema = z.object({
  id: z.number().int(),
  kind: z.enum(WORK_KINDS),
  weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  itemId: itemIdSchema,
  title: titleSchema,
  plannedSec: z.number().int().positive(),
  startedAtUtc: z.iso.datetime(),
  endedAtUtc: z.iso.datetime().nullable(),
  review: sessionReviewSchema.nullable(),
});
export type WorkSession = z.infer<typeof workSessionSchema>;

export const startSessionSchema = z.object({
  weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kind: z.enum(WORK_KINDS),
  itemId: itemIdSchema,
});

export const workViewSchema = z.object({
  weekStart: z.string(),
  // Null when Kickoff hasn't been started for this week.
  plan: workPlanSchema.nullable(),
  sessions: z.array(workSessionSchema),
});
export type WorkView = z.infer<typeof workViewSchema>;

/** The title and length of one planned session or task, or null if the plan has no such item. */
export function itemOf(plan: WorkPlan, kind: WorkKind, id: string): { title: string; plannedSec: number } | null {
  if (kind === "deep") {
    const session = plan.deepSessions.find((s) => s.id === id);
    return session ? { title: session.title, plannedSec: DEEP_WORK_SEC } : null;
  }
  const task = plan.shallowTasks.find((t) => t.id === id);
  return task ? { title: task.title, plannedSec: task.durationMin * 60 } : null;
}

function elapsedSec(session: WorkSession, now: Date): number {
  const end = session.endedAtUtc === null ? now.getTime() : Date.parse(session.endedAtUtc);
  return Math.max(0, Math.round((end - Date.parse(session.startedAtUtc)) / 1000));
}

export function remainingSec(session: WorkSession, now: Date): number {
  return Math.max(0, session.plannedSec - elapsedSec(session, now));
}

/** When a session counts as ended: now, but never past its planned length, so time away from the app isn't counted. */
export function finishedAt(session: WorkSession, now: Date): string {
  const plannedEnd = Date.parse(session.startedAtUtc) + session.plannedSec * 1000;
  return new Date(Math.min(now.getTime(), plannedEnd)).toISOString();
}

export type ItemStatus = "todo" | "running" | "time-up" | "needs-review" | "done";
export type WorkItem = { kind: WorkKind; id: string; title: string; plannedSec: number; status: ItemStatus; session: WorkSession | null };

function statusOf(session: WorkSession | null, now: Date): ItemStatus {
  if (session === null) return "todo";
  if (session.endedAtUtc === null) return remainingSec(session, now) > 0 ? "running" : "time-up";
  return session.review === null ? "needs-review" : "done";
}

function latestFor(sessions: WorkSession[], id: string): WorkSession | null {
  const mine = sessions.filter((s) => s.itemId === id);
  return mine.reduce<WorkSession | null>((latest, s) => (latest === null || s.startedAtUtc > latest.startedAtUtc ? s : latest), null);
}

/** Every planned deep session and shallow task, with where it stands. */
export function workItems(plan: WorkPlan, sessions: WorkSession[], now: Date): WorkItem[] {
  const item = (kind: WorkKind, id: string, title: string, plannedSec: number): WorkItem => {
    const session = latestFor(sessions, id);
    return { kind, id, title, plannedSec, status: statusOf(session, now), session };
  };
  return [
    ...plan.deepSessions.map((s) => item("deep", s.id, s.title, DEEP_WORK_SEC)),
    ...plan.shallowTasks.map((t) => item("shallow", t.id, t.title, t.durationMin * 60)),
  ];
}

export type WorkSummary = {
  deepDone: number;
  deepPlanned: number;
  focusedMin: number;
  avgFocus: number | null;
  avgDistractions: number | null;
  shallowDone: number;
  shallowPlanned: number;
};

const average = (values: number[]) => (values.length === 0 ? null : Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10);

/** The week's work numbers. Every finished session counts; averages use only the reviewed ones. */
export function workSummary(plan: WorkPlan, sessions: WorkSession[]): WorkSummary {
  const finished = sessions.filter((s) => s.endedAtUtc !== null);
  const deep = finished.filter((s) => s.kind === "deep");
  const reviews = deep.map((s) => s.review).filter((r): r is DeepReview => r?.kind === "deep");
  return {
    deepDone: deep.length,
    deepPlanned: plan.deepSessions.length,
    focusedMin: deep.reduce((sum, s) => sum + Math.round((Date.parse(s.endedAtUtc ?? s.startedAtUtc) - Date.parse(s.startedAtUtc)) / 60_000), 0),
    avgFocus: average(reviews.map((r) => r.focusScore)),
    avgDistractions: average(reviews.map((r) => r.distractions)),
    shallowDone: finished.length - deep.length,
    shallowPlanned: plan.shallowTasks.length,
  };
}
