// One hue, lighter to stronger, because easy, middle and hard are steps of one scale.
import {
  EASY_SHARE_TARGET_PCT,
  weeklyIntensity,
  type CardioSession,
} from "../../../core/heart";

const PARTS = [
  { key: "easyMin", label: "Easy (zones 1–2)", className: "bg-cardio/35" },
  { key: "middleMin", label: "Middle (zone 3)", className: "bg-cardio/65" },
  { key: "hardMin", label: "Hard (zones 4–5)", className: "bg-cardio" },
] as const;
const WEEKS_SHOWN = 8;

export function IntensityCard({ sessions }: { sessions: CardioSession[] }) {
  const weeks = weeklyIntensity(sessions).slice(-WEEKS_SHOWN).reverse();
  if (weeks.length === 0)
    return (
      <p className="text-sm text-muted">
        No sessions with heart rate zones in this timeframe.
      </p>
    );
  const maxMin = Math.max(
    ...weeks.map((w) => w.easyMin + w.middleMin + w.hardMin),
    1,
  );
  return (
    <div className="flex flex-col gap-3">
      <ul
        className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"
        aria-label="Legend"
      >
        {PARTS.map((part) => (
          <li key={part.key} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`size-2.5 rounded-sm ${part.className}`}
            />
            {part.label}
          </li>
        ))}
      </ul>
      <table className="w-full text-left text-sm">
        <thead className="text-xs whitespace-nowrap text-muted uppercase">
          <tr>
            <th className="py-1 pr-3 font-normal">Week of</th>
            <th className="w-full py-1 font-normal">
              <span className="sr-only">Minutes by intensity</span>
            </th>
            <th className="py-1 pl-3 text-right font-normal">Easy share</th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => {
            const meetsTarget = week.easySharePct >= EASY_SHARE_TARGET_PCT;
            return (
              <tr key={week.weekStart} className="border-t border-line">
                <td className="py-2 pr-3 font-mono whitespace-nowrap tabular-nums">
                  {week.weekStart}
                </td>
                <td className="py-2">
                  <div className="flex h-3 gap-0.5" aria-hidden="true">
                    {PARTS.map((part) =>
                      week[part.key] > 0 ? (
                        <span
                          key={part.key}
                          className={`rounded-sm ${part.className}`}
                          style={{
                            width: `${(week[part.key] / maxMin) * 100}%`,
                          }}
                        />
                      ) : null,
                    )}
                  </div>
                  <p className="mt-1 font-mono text-xs text-muted tabular-nums">
                    {week.easyMin} / {week.middleMin} / {week.hardMin} min
                  </p>
                </td>
                <td className="py-2 pl-3 text-right font-mono whitespace-nowrap tabular-nums">
                  {week.easySharePct}%
                  <span
                    className={`block font-sans text-xs ${meetsTarget ? "text-cardio" : "text-warning"}`}
                  >
                    {meetsTarget ? "80/20 ✓" : "Too hard"}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
