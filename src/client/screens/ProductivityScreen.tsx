import { useEffect, useState } from "react";
import {
  CHALLENGES,
  OUTPUTS,
  remainingSec,
  workItems,
  workSummary,
  type DeepReview,
  type SessionReview,
  type WorkItem,
  type WorkPlan,
  type WorkSession,
  type WorkView,
} from "../../core/work";
import { cancelWork, fetchWork, finishWork, saveWorkReview, startWork } from "../api";
import { Card } from "../components/Card";
import { Chip, TextField } from "../components/fields";
import { ScorePicker } from "../components/ScorePicker";
import { Stepper } from "../components/Stepper";
import { RemoteStatus, useRemote } from "../components/useRemote";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "../styles";
import { WEEK_START_HASH } from "../tabs";

const OUTPUT_LABELS = { all: "All of it", some: "Some", none: "None" } as const;
const CHALLENGE_LABELS = { "too-easy": "Too easy", right: "About right", "too-hard": "Too hard" } as const;
const STATUS_LABELS = { running: "Running", "time-up": "Time's up", "needs-review": "Needs review", done: "Done" } as const;

/** 3:00:00 or 25:00: hours only when there are any. */
export function formatClock(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

const minutesLabel = (sec: number) => (sec >= 3600 ? `${sec / 3600} h` : `${sec / 60} min`);

/** Ticks once a second while a timer is on screen. */
function useNow(ticking: boolean): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => { setNow(new Date()); }, 1000);
    return () => { clearInterval(timer); };
  }, [ticking]);
  return now;
}

/** The Productivity tab: this week's deep work sessions and shallow tasks from Kickoff, their timers, and a review after each. */
export function ProductivityScreen() {
  const { state, reload } = useRemote(fetchWork, "work");
  return (
    <div className="flex flex-col gap-6">
      <h1 className="sr-only">Productivity</h1>
      {state.kind === "ready" ? <Work view={state.data} reload={reload} /> : <RemoteStatus state={state} what="work" onRetry={reload} />}
    </div>
  );
}

function Work({ view, reload }: { view: WorkView; reload: () => void }) {
  const plan = view.plan;
  const hasItems = plan !== null && plan.deepSessions.length + plan.shallowTasks.length > 0;
  const active = view.sessions.some((s) => s.endedAtUtc === null);
  const now = useNow(active);
  if (!hasItems) return <NoPlan />;
  const items = workItems(plan, view.sessions, now);
  const timer = items.find((i) => i.status === "running" || i.status === "time-up");
  const toReview = items.find((i) => i.status === "needs-review");
  return (
    <>
      {timer?.session && <Timer item={timer} session={timer.session} now={now} onChanged={reload} />}
      {!timer && toReview?.session && <Review key={toReview.session.id} item={toReview} session={toReview.session} onSaved={reload} />}
      <WeekNumbers plan={plan} sessions={view.sessions} />
      <ItemList
        id="deep-list"
        domain="Deep work"
        title="Sessions"
        items={items.filter((i) => i.kind === "deep")}
        weekStart={view.weekStart}
        busy={timer !== undefined}
        onChanged={reload}
      />
      <ItemList
        id="shallow-list"
        domain="Shallow work"
        title="Tasks"
        items={items.filter((i) => i.kind === "shallow")}
        weekStart={view.weekStart}
        busy={timer !== undefined}
        onChanged={reload}
      />
    </>
  );
}

function NoPlan() {
  return (
    <Card id="work-empty" domain="Productivity" title="Nothing planned" domainClass="text-protocol">
      <p className="text-sm text-muted">
        Set this week's deep work goal, title each 3-hour session, and add shallow tasks in Kickoff. They show up here with their timers.
      </p>
      <a href={WEEK_START_HASH} className={`self-start ${PRIMARY_BUTTON}`}>
        Plan in Kickoff
      </a>
    </Card>
  );
}

function WeekNumbers({ plan, sessions }: { plan: WorkPlan; sessions: WorkSession[] }) {
  const sum = workSummary(plan, sessions);
  const hours = Math.round((sum.focusedMin / 60) * 10) / 10;
  return (
    <Card id="work-week" domain="Deep work" title="This week" domainClass="text-protocol">
      {plan.deepGoal.trim() !== "" && <p className="text-sm">Goal: {plan.deepGoal}</p>}
      <p>
        <span className="font-mono text-lg font-bold tabular-nums">
          {sum.deepDone}/{sum.deepPlanned}
        </span>{" "}
        <span className="text-sm text-muted">deep work blocks</span>
      </p>
      <dl className="grid grid-cols-3 gap-2 text-sm">
        <Stat label="Focused" value={`${hours} h`} />
        <Stat label="Avg focus" value={sum.avgFocus === null ? "no reviews" : `${sum.avgFocus}/5`} />
        <Stat label="Breaks per block" value={sum.avgDistractions === null ? "no reviews" : `${sum.avgDistractions}`} />
      </dl>
      <p className="text-sm text-muted">
        Shallow tasks: <span className="font-mono tabular-nums">{sum.shallowDone}/{sum.shallowPlanned}</span>
      </p>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-mono tabular-nums">{value}</dd>
    </div>
  );
}

function ItemList(props: { id: string; domain: string; title: string; items: WorkItem[]; weekStart: string; busy: boolean; onChanged: () => void }) {
  const { id, domain, title, items, weekStart, busy, onChanged } = props;
  const [error, setError] = useState<string | null>(null);
  if (items.length === 0) return null;
  const start = async (item: WorkItem) => {
    const result = await startWork({ weekStart, kind: item.kind, itemId: item.id });
    if ("error" in result) setError(result.error);
    onChanged();
  };
  return (
    <Card id={id} domain={domain} title={title} domainClass="text-protocol">
      <ul className="flex flex-col divide-y divide-line">
        {items.map((item) => (
          <li key={item.id} className="flex min-h-14 items-center justify-between gap-3 py-2">
            <span className="flex flex-col">
              <span className="text-sm">{item.title.trim() === "" ? "Untitled" : item.title}</span>
              <span className="font-mono text-xs text-muted tabular-nums">{minutesLabel(item.plannedSec)}</span>
            </span>
            {item.status === "todo" ? (
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} aria-label={`Start ${item.title}`} onClick={() => { void start(item); }}>
                Start
              </button>
            ) : (
              <span className="text-sm text-muted">{STATUS_LABELS[item.status]}</span>
            )}
          </li>
        ))}
      </ul>
      {error !== null && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </Card>
  );
}

function Timer({ item, session, now, onChanged }: { item: WorkItem; session: WorkSession; now: Date; onChanged: () => void }) {
  const left = remainingSec(session, now);
  const finish = async () => {
    await finishWork(session.id);
    onChanged();
  };
  const cancel = async () => {
    await cancelWork(session.id);
    onChanged();
  };
  return (
    <Card id="timer-heading" domain={item.kind === "deep" ? "Deep work" : "Shallow work"} title={item.title.trim() === "" ? "Untitled" : item.title} domainClass="text-protocol">
      <p role="timer" aria-label="Time left" className="font-mono text-display font-bold tabular-nums">
        {formatClock(left)}
      </p>
      {left === 0 && <p className="text-sm">Time's up. Finish to review how it went.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={PRIMARY_BUTTON} onClick={() => { void finish(); }}>
          {left === 0 ? "Finish" : "Finish early"}
        </button>
        {left > 0 && (
          <button type="button" className={SECONDARY_BUTTON} onClick={() => { void cancel(); }}>
            Cancel timer
          </button>
        )}
      </div>
    </Card>
  );
}

type DeepDraft = {
  focusScore: number | null;
  output: DeepReview["output"] | null;
  distractions: number;
  phoneAway: boolean | null;
  challenge: DeepReview["challenge"] | null;
  energyScore: number | null;
  nextStep: string;
};
const EMPTY_DEEP: DeepDraft = { focusScore: null, output: null, distractions: 0, phoneAway: null, challenge: null, energyScore: null, nextStep: "" };

function completeDeep(d: DeepDraft): SessionReview | null {
  const { focusScore, output, phoneAway, challenge, energyScore } = d;
  if (focusScore === null || output === null || phoneAway === null || challenge === null || energyScore === null) return null;
  return { kind: "deep", focusScore, output, distractions: d.distractions, phoneAway, challenge, energyScore, nextStep: d.nextStep };
}

/** The questionnaire after a timer ends. Deep work asks more; shallow work only what got done. */
function Review({ item, session, onSaved }: { item: WorkItem; session: WorkSession; onSaved: () => void }) {
  const [deep, setDeep] = useState<DeepDraft>(EMPTY_DEEP);
  const [output, setOutput] = useState<(typeof OUTPUTS)[number] | null>(null);
  const [note, setNote] = useState("");
  const review: SessionReview | null =
    item.kind === "deep" ? completeDeep(deep) : output === null ? null : { kind: "shallow", output, note };
  const save = async () => {
    if (review === null) return;
    await saveWorkReview(session.id, review);
    onSaved();
  };
  const setD = (change: Partial<DeepDraft>) => { setDeep({ ...deep, ...change }); };
  return (
    <Card id="review-heading" domain="Review" title={item.title.trim() === "" ? "How did it go?" : item.title} domainClass="text-protocol">
      <ChipGroup
        label={item.kind === "deep" ? "Did you get done what you set out to?" : "Did you get it done?"}
        options={OUTPUTS}
        labels={OUTPUT_LABELS}
        value={item.kind === "deep" ? deep.output : output}
        onPick={(picked) => { if (item.kind === "deep") setD({ output: picked }); else setOutput(picked); }}
      />
      {item.kind === "deep" ? (
        <>
          <ScorePicker label="How deep was your focus? (1 scattered, 5 fully absorbed)" value={deep.focusScore} onPick={(focusScore) => { setD({ focusScore }); }} />
          <Stepper label="Times your attention broke" value={deep.distractions} max={50} onChange={(distractions) => { setD({ distractions }); }} />
          <ChipGroup label="Phone out of reach?" options={["yes", "no"] as const} labels={{ yes: "Yes", no: "No" }} value={deep.phoneAway === null ? null : deep.phoneAway ? "yes" : "no"} onPick={(v) => { setD({ phoneAway: v === "yes" }); }} />
          <ChipGroup label="The work was" options={CHALLENGES} labels={CHALLENGE_LABELS} value={deep.challenge} onPick={(challenge) => { setD({ challenge }); }} />
          <ScorePicker label="Energy left (1 drained, 5 fresh)" value={deep.energyScore} onPick={(energyScore) => { setD({ energyScore }); }} />
          <TextField label="Next step, so you can start fast next time" value={deep.nextStep} maxLength={200} onChange={(nextStep) => { setD({ nextStep }); }} />
        </>
      ) : (
        <TextField label="Note (optional)" value={note} maxLength={200} onChange={setNote} />
      )}
      <button type="button" className={`self-start ${PRIMARY_BUTTON} disabled:opacity-40`} disabled={review === null} onClick={() => { void save(); }}>
        Save review
      </button>
    </Card>
  );
}

function ChipGroup<T extends string>({ label, options, labels, value, onPick }: { label: string; options: readonly T[]; labels: Record<T, string>; value: T | null; onPick: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <p className="text-sm">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Chip key={option} label={labels[option]} pressed={value === option} onToggle={() => { onPick(option); }} />
        ))}
      </div>
    </div>
  );
}
