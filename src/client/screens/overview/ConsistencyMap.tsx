import { useState } from "react";
import { HABITS, type Habit, type HabitWeek } from "../../../core/overview";
import { Chip } from "../../components/fields";

export const HABIT_LABELS: Record<Habit, string> = {
  lifts: "Lifts",
  cardio: "Cardio",
  morning: "Morning protocol",
  calories: "Calories",
  deepWork: "Deep work",
};

const cellClass = (done: boolean | null) =>
  done === true
    ? "bg-protocol"
    : done === false
      ? "bg-line"
      : "border border-line";

function HabitRow({ habit, weeks }: { habit: Habit; weeks: HabitWeek[] }) {
  const total = weeks.reduce((sum, w) => sum + w.doneCount, 0);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex max-w-xs items-baseline justify-between text-sm">
        <h3 className="font-semibold">{HABIT_LABELS[habit]}</h3>
        <span className="font-mono text-xs text-muted tabular-nums">
          {total} days in 12 weeks
        </span>
      </div>
      <ol
        className="grid max-w-xs grid-cols-12 gap-1"
        aria-label={`${HABIT_LABELS[habit]}, days done per week`}
      >
        {weeks.map((week) => (
          <li
            key={week.weekStart}
            className="flex flex-col gap-0.5"
            title={`Week of ${week.weekStart}: ${week.doneCount} of 7`}
          >
            <span className="sr-only">
              Week of {week.weekStart}: {week.doneCount} of 7 days
            </span>
            {week.days.map((day) => (
              <span
                key={day.date}
                aria-hidden="true"
                className={`aspect-square w-full rounded-[2px] ${cellClass(day.done)}`}
              />
            ))}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Each habit as 12 week columns of 7 days. Done days fill; a missed day is just empty, with no streak to break. */
export function ConsistencyMap({
  weeksOf,
}: {
  weeksOf: (habit: Habit) => HabitWeek[];
}) {
  const [shown, setShown] = useState<Set<Habit>>(new Set(HABITS));
  const toggle = (habit: Habit) => {
    const next = new Set(shown);
    if (next.has(habit)) next.delete(habit);
    else next.add(habit);
    setShown(next);
  };
  return (
    <div className="flex flex-col gap-4">
      <div
        role="group"
        aria-label="Rows shown"
        className="flex flex-wrap gap-2"
      >
        {HABITS.map((habit) => (
          <Chip
            key={habit}
            label={HABIT_LABELS[habit]}
            pressed={shown.has(habit)}
            onToggle={() => {
              toggle(habit);
            }}
          />
        ))}
      </div>
      <ul
        className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"
        aria-label="Legend"
      >
        {([true, false, null] as const).map((done) => (
          <li key={String(done)} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`size-2.5 rounded-[2px] ${cellClass(done)}`}
            />
            {done === true
              ? "Done"
              : done === false
                ? "Logged as not done"
                : "Nothing logged"}
          </li>
        ))}
      </ul>
      <div className="grid gap-5 lg:grid-cols-2">
        {HABITS.filter((h) => shown.has(h)).map((habit) => (
          <HabitRow key={habit} habit={habit} weeks={weeksOf(habit)} />
        ))}
      </div>
    </div>
  );
}
