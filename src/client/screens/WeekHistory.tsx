import type { WeekHistoryEntry } from "../../core/week";
import { fetchWeekHistory } from "../api";
import { Card } from "../components/Card";
import { RemoteStatus, useRemote } from "../components/useRemote";

const dash = <span className="text-muted">–</span>;
const value = (n: number | null | undefined, suffix = "") =>
  n === null || n === undefined ? dash : `${n}${suffix}`;
const signedKg = (n: number | null) =>
  n === null ? dash : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)} kg`;

// A week with nothing logged would be a row of dashes, so it is left out.
function hasData({ scores, scorecard: card }: WeekHistoryEntry): boolean {
  return (
    scores !== null ||
    card.keystonePct !== null ||
    card.deepWorkBlocks.done > 0 ||
    card.bigRocks !== null ||
    card.weightMedianKg !== null
  );
}

function HistoryRow({ week }: { week: WeekHistoryEntry }) {
  const { scorecard: card, scores } = week;
  return (
    <tr className="border-t border-line">
      <td className="py-2 pr-3 whitespace-nowrap">{week.weekStart}</td>
      <td className="py-2 pl-2 text-right whitespace-nowrap">
        {scores ? (
          <>
            {value(scores.energy)} / {value(scores.training)} /{" "}
            {value(scores.focus)}
          </>
        ) : (
          <span className="font-sans text-muted">No debrief</span>
        )}
      </td>
      <td className="py-2 pl-2 text-right">{value(card.keystonePct, "%")}</td>
      <td className="py-2 pl-2 text-right">
        {card.deepWorkBlocks.done}
        {card.deepWorkBlocks.target !== null &&
          ` / ${card.deepWorkBlocks.target}`}
      </td>
      <td className="py-2 pl-2 text-right">
        {card.bigRocks
          ? `${card.bigRocks.done} / ${card.bigRocks.total}`
          : dash}
      </td>
      <td className="py-2 pl-2 text-right whitespace-nowrap">
        {signedKg(card.weightChangeKg)}
      </td>
    </tr>
  );
}

/** The last 8 weeks side by side, so a debrief can compare this week with the ones before. */
export function WeekHistory() {
  const { state, reload } = useRemote(fetchWeekHistory, "week history");
  return (
    <Card
      id="history-heading"
      domain="History"
      title="Week over week"
      domainClass="text-protocol"
    >
      {state.kind !== "ready" ? (
        <RemoteStatus state={state} what="week history" onRetry={reload} />
      ) : !state.data.some(hasData) ? (
        <p className="text-sm text-muted">
          No past weeks yet. Each finished week shows up here, so you can
          compare.
        </p>
      ) : (
        // On a phone the table scrolls sideways, so the keyboard must reach it too.
        <div
          tabIndex={0}
          role="region"
          aria-label="Past weeks table"
          className="overflow-x-auto rounded-sm focus-visible:outline-2 focus-visible:outline-text"
        >
          <table className="w-full text-left text-sm">
            <thead className="text-xs whitespace-nowrap text-muted uppercase">
              <tr>
                <th className="py-2 pr-3 font-normal">Week of</th>
                <th className="py-2 pl-2 text-right font-normal">
                  <abbr
                    title="Energy, training and focus scores, 1 to 5"
                    className="no-underline"
                  >
                    E / T / F
                  </abbr>
                </th>
                <th className="py-2 pl-2 text-right font-normal">Keystones</th>
                <th className="py-2 pl-2 text-right font-normal">Deep work</th>
                <th className="py-2 pl-2 text-right font-normal">Rocks</th>
                <th className="py-2 pl-2 text-right font-normal">Weight</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {state.data.filter(hasData).map((week) => (
                <HistoryRow key={week.weekStart} week={week} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
