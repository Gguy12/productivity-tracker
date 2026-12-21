import { useState } from "react";
import { z } from "zod";
import { addDays, isoWeekOf, WEEKDAYS, type DateKey } from "../../core/dates";
import { MISS_REASON_LABELS, planCoachSchema, type PlanCoach } from "../../core/week-coach";
import {
  CONSTRAINT_TAGS,
  emptyPlan,
  missingToLock,
  MAX_RULES,
  weekPlanSchema,
  withRock,
  type LockGap,
  type RockIndex,
  type WeekPlan,
  type WeekTargets,
} from "../../core/week";
import { Chip, TextField } from "../components/fields";
import { Stepper } from "../components/Stepper";
import { CalendarCard } from "./CalendarCard";
import { KickoffWork } from "./KickoffWork";
import { Wizard } from "../components/Wizard";
import { formatDayLabel } from "../format";
import { CARD, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../styles";
import { useWeekDocument } from "../week-sync";

// The coach is missing offline; the plan still works without it.
const answerSchema = z.object({ plan: weekPlanSchema, lastUpgrade: z.string().nullable(), coach: planCoachSchema.nullable().default(null) });
type Answer = z.infer<typeof answerSchema>;

const TAG_LABELS: Record<(typeof CONSTRAINT_TAGS)[number], string> = {
  normal: "Normal week",
  "heavy-work": "Heavy work or commute",
  "travel-or-duty": "Travel or duty",
  "late-nights": "Social or late nights",
  deload: "Deload week",
};

const ROCK_LABELS = ["Work or study rock", "Training rock", "Personal rock"] as const;
const ROCK_INDEXES: RockIndex[] = [0, 1, 2];

export function weekLabel(weekStart: DateKey): string {
  return `Week ${isoWeekOf(weekStart)} · ${formatDayLabel(weekStart)} to ${formatDayLabel(addDays(weekStart, 6))}`;
}

export function WeekStartScreen() {
  const { state, doc: plan, sync, update } = useWeekDocument<Answer, WeekPlan>({
    kind: "plan",
    answerSchema,
    docSchema: weekPlanSchema,
    docOf: (answer) => answer.plan,
    withDoc: (answer, doc) => ({ ...answer, plan: doc }),
    offlineAnswer: (weekStart) => ({ plan: emptyPlan(weekStart), lastUpgrade: null, coach: null }),
  });

  if (state.kind === "loading" || plan === null) {
    return (
      <p role="status" className="text-sm text-muted">
        Loading Kickoff…
      </p>
    );
  }

  const set = (changes: Partial<WeekPlan>) => {
    update({ ...plan, ...changes });
  };

  if (plan.lockedAtUtc !== null) return <LockedWeek plan={plan} onUnlock={() => { update({ ...plan, lockedAtUtc: null }, { now: true }); }} />;

  const gaps = missingToLock(plan);
  const { lastUpgrade, coach } = state.answer;
  return (
    <Wizard
      domain="Kickoff"
      title="Plan"
      subtitle={weekLabel(plan.weekStart)}
      targetMin={8}
      sync={sync}
      notice={
        lastUpgrade !== null && (
          <p className="rounded-md border border-protocol/40 bg-protocol/10 px-4 py-3 text-sm">
            <span className="font-semibold">Last week's one change:</span> {lastUpgrade}
          </p>
        )
      }
      steps={[
        {
          title: "Reality check",
          content: (
            <>
              {coach !== null && <YourNumbers coach={coach} />}
              <p className="text-sm text-muted">What will make this week harder?</p>
              <div className="flex flex-wrap gap-2">
                {CONSTRAINT_TAGS.map((tag) => {
                  const on = plan.constraintTags.includes(tag);
                  return (
                    <Chip
                      key={tag}
                      label={TAG_LABELS[tag]}
                      pressed={on}
                      onToggle={() => {
                        set({ constraintTags: on ? plan.constraintTags.filter((t) => t !== tag) : [...plan.constraintTags, tag] });
                      }}
                    />
                  );
                })}
              </div>
              <TextField
                label="Which days are tight for training or deep work?"
                value={plan.tightDaysNote}
                maxLength={200}
                onChange={(tightDaysNote) => {
                  set({ tightDaysNote });
                }}
              />
              <HardestDay plan={plan} set={set} />
            </>
          ),
        },
        {
          title: "3 big rocks",
          content: (
            <>
              <p className="text-sm text-muted">One commitment per area. Never more than 3.</p>
              {ROCK_INDEXES.map((i) => (
                <TextField
                  key={i}
                  label={ROCK_LABELS[i]}
                  value={plan.bigRocks[i].text}
                  maxLength={120}
                  onChange={(text) => {
                    update(withRock(plan, i, { text }));
                  }}
                />
              ))}
            </>
          ),
        },
        { title: "If-then rules", content: <RulesStep plan={plan} set={set} /> },
        { title: "Deep and shallow work", content: <KickoffWork plan={plan} set={set} /> },
        {
          title: "Targets",
          content: (
            <TargetsStep
              targets={plan.targets}
              suggestion={coach?.suggestion ?? null}
              onChange={(targets) => {
                set({ targets });
              }}
            />
          ),
        },
      ]}
      finish={(goTo) => <LockButton gaps={gaps} goTo={goTo} onLock={() => { update({ ...plan, lockedAtUtc: new Date().toISOString() }, { now: true }); }} />}
    />
  );
}

const GAP_STEP = { "big-rocks": "3 big rocks", rules: "If-then rules" } as const;

/** Always pressable, so a phone shows why the week can't be locked yet instead of a button that does nothing. */
function LockButton({ gaps, goTo, onLock }: { gaps: LockGap[]; goTo: (title: string) => void; onLock: () => void }) {
  const [shown, setShown] = useState(false);
  const first = gaps[0];
  return (
    <div className="flex flex-col items-end gap-2">
      <button
        type="button"
        className={PRIMARY_BUTTON}
        aria-describedby={shown && first ? "lock-gaps" : undefined}
        onClick={() => {
          if (first) setShown(true);
          else onLock();
        }}
      >
        Lock week
      </button>
      {shown && first && (
        <div id="lock-gaps" role="alert" className="flex flex-col items-end gap-1 text-right text-sm">
          <p className="font-semibold">Can't lock yet:</p>
          <ul>
            {gaps.map((gap) => <li key={gap.text}>{gap.text}</li>)}
          </ul>
          <button type="button" className={SECONDARY_BUTTON} onClick={() => { goTo(GAP_STEP[first.part]); }}>
            Go to {GAP_STEP[first.part]}
          </button>
        </div>
      )}
    </div>
  );
}

function RulesStep({ plan, set }: { plan: WeekPlan; set: (changes: Partial<WeekPlan>) => void }) {
  const rules = plan.ifThenRules;
  const setRule = (index: number, changes: Partial<WeekPlan["ifThenRules"][number]>) => {
    set({ ifThenRules: rules.map((rule, i) => (i === index ? { ...rule, ...changes } : rule)) });
  };
  return (
    <>
      <p className="text-sm text-muted">At most {MAX_RULES}. Name the obstacle, then a fallback you can do in 2 minutes.</p>
      {rules.map((rule, i) => (
        <fieldset key={i} className="flex flex-col gap-3 rounded-md border border-line p-4">
          <legend className="px-1 text-xs tracking-wide text-muted uppercase">Rule {i + 1}</legend>
          <TextField label="Main obstacle" value={rule.obstacle} maxLength={200} onChange={(obstacle) => { setRule(i, { obstacle }); }} />
          <TextField label="IF" placeholder="I get home exhausted after 19:30" value={rule.ifCue} maxLength={200} onChange={(ifCue) => { setRule(i, { ifCue }); }} />
          <TextField label="THEN I will" placeholder="drink my shake and do a 30-min top-set session" value={rule.thenAction} maxLength={200} onChange={(thenAction) => { setRule(i, { thenAction }); }} />
          <button
            type="button"
            className={`self-start ${SECONDARY_BUTTON}`}
            onClick={() => {
              set({ ifThenRules: rules.filter((_, index) => index !== i) });
            }}
          >
            Remove rule {i + 1}
          </button>
        </fieldset>
      ))}
      {rules.length < MAX_RULES && (
        <button
          type="button"
          className={`self-start ${SECONDARY_BUTTON}`}
          onClick={() => {
            set({ ifThenRules: [...rules, { obstacle: "", ifCue: "", thenAction: "" }] });
          }}
        >
          Add a rule
        </button>
      )}
    </>
  );
}

function TargetsStep({ targets, suggestion, onChange }: { targets: WeekTargets; suggestion: PlanCoach["suggestion"]; onChange: (targets: WeekTargets) => void }) {
  return (
    <>
      <p className="text-sm text-muted">Pre-filled from last week.</p>
      {suggestion !== null && suggestion.workouts !== targets.liftingSessions && (
        <div className="flex flex-col gap-2 rounded-md border border-line p-4">
          <p className="text-sm">
            Realistic this week: <span className="font-mono tabular-nums">{suggestion.workouts}</span> lifting sessions. <span className="text-muted">{suggestion.why}</span>
          </p>
          <button type="button" className={`self-start ${SECONDARY_BUTTON}`} onClick={() => { onChange({ ...targets, liftingSessions: suggestion.workouts }); }}>
            Use {suggestion.workouts}
          </button>
        </div>
      )}
      <Stepper label="Lifting sessions" value={targets.liftingSessions} max={14} onChange={(liftingSessions) => { onChange({ ...targets, liftingSessions }); }} />
      <Stepper label="Cardio sessions" value={targets.cardioSessions} max={14} onChange={(cardioSessions) => { onChange({ ...targets, cardioSessions }); }} />
      <p className="text-sm">
        Deep work blocks: <span className="font-mono tabular-nums">{targets.deepWorkBlocks}</span> <span className="text-muted">(one per session you planned)</span>
      </p>
    </>
  );
}

const DAY_LABELS: Record<(typeof WEEKDAYS)[number], string> = {
  sunday: "Sun", monday: "Mon", tuesday: "Tue", wednesday: "Wed", thursday: "Thu", friday: "Fri", saturday: "Sat",
};
// Sunday first, like the week itself.
const WEEK_ORDER = WEEKDAYS;

/** Last week from the numbers, and the miss reasons that keep coming back, before planning. */
function YourNumbers({ coach }: { coach: PlanCoach }) {
  const { lastWeek, recurring } = coach;
  return (
    <section aria-label="Your numbers" className="flex flex-col gap-1 rounded-md border border-line p-4 text-sm">
      <p>
        Last week: <span className="font-mono tabular-nums">{lastWeek.done}{lastWeek.goal === null ? "" : `/${lastWeek.goal}`}</span> workouts
        {lastWeek.missed.length > 0 && `, ${lastWeek.missed.length} planned missed`}.
      </p>
      {recurring.length > 0 && (
        <p className="text-muted">
          Misses keep coming from: {recurring.map((r) => `${MISS_REASON_LABELS[r.reason].toLowerCase()} (${r.count})`).join(", ")}. Plan around it below.
        </p>
      )}
    </section>
  );
}

function HardestDay({ plan, set }: { plan: WeekPlan; set: (changes: Partial<WeekPlan>) => void }) {
  return (
    <>
      <div role="group" aria-label="Hardest day to train" className="flex flex-col gap-2">
        <p className="text-sm">Hardest day to train</p>
        <div className="flex flex-wrap gap-2">
          {WEEK_ORDER.map((day) => (
            <Chip key={day} label={DAY_LABELS[day]} pressed={plan.hardestDay === day} onToggle={() => { set({ hardestDay: plan.hardestDay === day ? null : day }); }} />
          ))}
        </div>
      </div>
      {plan.hardestDay !== null && (
        <TextField
          label="If that day goes wrong, my short backup workout is"
          placeholder="20 minutes: the first two exercises only"
          value={plan.backupPlan}
          maxLength={200}
          onChange={(backupPlan) => {
            set({ backupPlan });
          }}
        />
      )}
    </>
  );
}

function LockedWeek({ plan, onUnlock }: { plan: WeekPlan; onUnlock: () => void }) {
  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-4">
      <h1 className="text-base font-bold tracking-wide uppercase">
        <span className="text-protocol">Kickoff</span> · Locked
      </h1>
      <p className="text-xs tracking-wide text-muted uppercase">{weekLabel(plan.weekStart)}</p>
      <section aria-labelledby="rocks-heading" className={CARD}>
        <h2 id="rocks-heading" className="text-sm font-bold tracking-wide uppercase">
          Big rocks
        </h2>
        <ul className="flex flex-col gap-1 text-sm">
          {plan.bigRocks.map((rock) => (
            <li key={rock.area}>{rock.text}</li>
          ))}
        </ul>
        {plan.ifThenRules.map((rule, i) => (
          <p key={i} className="text-sm text-muted">
            IF {rule.ifCue} THEN {rule.thenAction}
          </p>
        ))}
        {plan.work.deepSessions.length + plan.work.shallowTasks.length > 0 && (
          <p className="text-sm text-muted">
            Deep work: {plan.work.deepSessions.length} sessions{plan.work.deepGoal.trim() === "" ? "" : ` toward ${plan.work.deepGoal}`}. Shallow tasks:{" "}
            {plan.work.shallowTasks.length}. Timers are in <a href="#productivity" className="underline">Productivity</a>.
          </p>
        )}
        {plan.hardestDay !== null && plan.backupPlan.trim() !== "" && (
          <p className="text-sm text-muted">
            Backup for {DAY_LABELS[plan.hardestDay]}: {plan.backupPlan}
          </p>
        )}
      </section>
      <button type="button" className={`self-start ${SECONDARY_BUTTON}`} onClick={onUnlock}>
        Unlock to edit
      </button>
      <CalendarCard />
    </div>
  );
}
