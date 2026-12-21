import { Fragment, useState } from "react";
import type { Session } from "../../../core/lifts";

const SHOWN = 10;

export function SessionsTable({ sessions }: { sessions: Session[] }) {
  const [open, setOpen] = useState<string | null>(null);
  if (sessions.length === 0)
    return <p className="text-sm text-muted">No sessions in this timeframe.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs whitespace-nowrap text-muted uppercase">
          <tr>
            <th className="py-2 font-normal">Date</th>
            <th className="py-2 font-normal">Session</th>
            <th className="py-2 pl-2 text-right font-normal">Sets</th>
            <th className="py-2 pl-2 text-right font-normal">Avg RPE</th>
            <th className="py-2 pl-2 text-right font-normal whitespace-nowrap">
              PRs
            </th>
          </tr>
        </thead>
        <tbody>
          {sessions.slice(0, SHOWN).map((session) => {
            const key = `${session.date}|${session.workoutName}`;
            const expanded = open === key;
            return (
              <Fragment key={key}>
                <tr className="border-t border-line">
                  <td className="py-2 pr-3 font-mono whitespace-nowrap tabular-nums">
                    {session.date}
                  </td>
                  <td className="py-2">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      className="min-h-11 text-left underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-text"
                      onClick={() => {
                        setOpen(expanded ? null : key);
                      }}
                    >
                      {session.workoutName || "Workout"}
                    </button>
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {session.workingSets}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {session.avgRpe ?? "Missing"}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {session.prs > 0 ? (
                      <span className="text-strength">{session.prs}</span>
                    ) : (
                      "0"
                    )}
                  </td>
                </tr>
                {expanded && (
                  <tr>
                    <td colSpan={5} className="pb-3">
                      <ul className="flex flex-col gap-1 rounded-md bg-bg/40 p-3 font-mono text-xs tabular-nums">
                        {session.sets.map((s) => (
                          <li
                            key={`${s.exerciseName}|${s.setNumber}`}
                            className={
                              s.setType === "WARMUP" ? "text-muted" : ""
                            }
                          >
                            {s.exerciseName} #{s.setNumber}:{" "}
                            {s.weightKg === null
                              ? "body weight"
                              : `${s.weightKg} kg`}{" "}
                            × {s.reps ?? "?"}
                            {s.rpe === null ? "" : ` @ RPE ${s.rpe}`}
                            {s.setType === "WARMUP" ? " (warm-up)" : ""}
                          </li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
