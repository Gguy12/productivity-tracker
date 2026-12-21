import { MAX_DEEP_SESSIONS, MAX_SHALLOW_TASKS, SHALLOW_MINUTES, type WorkPlan } from "../../core/work";
import type { WeekPlan } from "../../core/week";
import { Chip, TextField } from "../components/fields";
import { SECONDARY_BUTTON } from "../styles";

const DEFAULT_SHALLOW_MIN = 30;

/** Kickoff step: the deep work goal, a title per 3-hour session, and short shallow tasks. They appear in Productivity. */
export function KickoffWork({ plan, set }: { plan: WeekPlan; set: (changes: Partial<WeekPlan>) => void }) {
  const work = plan.work;
  // The deep work target follows the number of planned sessions, so the two never disagree.
  const setWork = (change: Partial<WorkPlan>) => {
    const next = { ...work, ...change };
    set({ work: next, targets: { ...plan.targets, deepWorkBlocks: next.deepSessions.length } });
  };
  const deep = work.deepSessions;
  const shallow = work.shallowTasks;
  return (
    <>
      <TextField
        label="Deep work goal this week"
        placeholder="Finish the first draft of chapter 2"
        value={work.deepGoal}
        maxLength={200}
        onChange={(deepGoal) => { setWork({ deepGoal }); }}
      />
      <p className="text-sm text-muted">Each deep work session is a 3-hour timer. Name what each one is for.</p>
      {deep.map((session, i) => (
        <div key={session.id} className="flex items-end gap-2">
          <div className="flex-1">
            <TextField
              label={`Deep work session ${i + 1}`}
              value={session.title}
              maxLength={120}
              onChange={(title) => { setWork({ deepSessions: deep.map((s, j) => (j === i ? { ...s, title } : s)) }); }}
            />
          </div>
          <button type="button" className={SECONDARY_BUTTON} aria-label={`Remove deep work session ${i + 1}`} onClick={() => { setWork({ deepSessions: deep.filter((_, j) => j !== i) }); }}>
            Remove
          </button>
        </div>
      ))}
      {deep.length < MAX_DEEP_SESSIONS && (
        <button type="button" className={`self-start ${SECONDARY_BUTTON}`} onClick={() => { setWork({ deepSessions: [...deep, { id: crypto.randomUUID(), title: "" }] }); }}>
          Add deep work session
        </button>
      )}
      <p className="text-sm text-muted">Shallow work: tasks that don't need hard thinking, like cleaning or cooking, with a short timer.</p>
      {shallow.map((task, i) => (
        <fieldset key={task.id} className="flex flex-col gap-3 rounded-md border border-line p-4">
          <legend className="px-1 text-xs tracking-wide text-muted uppercase">Shallow task {i + 1}</legend>
          <TextField
            label="Task"
            placeholder="Clean the room"
            value={task.title}
            maxLength={120}
            onChange={(title) => { setWork({ shallowTasks: shallow.map((t, j) => (j === i ? { ...t, title } : t)) }); }}
          />
          <div role="group" aria-label={`Shallow task ${i + 1} length`} className="flex flex-wrap gap-2">
            {SHALLOW_MINUTES.map((durationMin) => (
              <Chip
                key={durationMin}
                label={`${durationMin} min`}
                pressed={task.durationMin === durationMin}
                onToggle={() => { setWork({ shallowTasks: shallow.map((t, j) => (j === i ? { ...t, durationMin } : t)) }); }}
              />
            ))}
          </div>
          <button type="button" className={`self-start ${SECONDARY_BUTTON}`} onClick={() => { setWork({ shallowTasks: shallow.filter((_, j) => j !== i) }); }}>
            Remove task {i + 1}
          </button>
        </fieldset>
      ))}
      {shallow.length < MAX_SHALLOW_TASKS && (
        <button
          type="button"
          className={`self-start ${SECONDARY_BUTTON}`}
          onClick={() => { setWork({ shallowTasks: [...shallow, { id: crypto.randomUUID(), title: "", durationMin: DEFAULT_SHALLOW_MIN }] }); }}
        >
          Add shallow task
        </button>
      )}
    </>
  );
}
