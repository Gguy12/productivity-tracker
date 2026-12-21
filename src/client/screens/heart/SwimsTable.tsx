import { swimPaceSecPer100m, type CardioSession } from "../../../core/heart";

const SHOWN = 10;

function formatPace(sec: number | null): string {
  if (sec === null) return "Missing";
  const whole = Math.round(sec);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export function SwimsTable({ swims }: { swims: CardioSession[] }) {
  if (swims.length === 0)
    return <p className="text-sm text-muted">No swims in this timeframe.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs whitespace-nowrap text-muted uppercase">
          <tr>
            <th className="py-2 pr-3 font-normal">Date</th>
            <th className="py-2 pl-2 text-right font-normal">Distance</th>
            <th className="py-2 pl-2 text-right font-normal">Per 100 m</th>
            <th className="py-2 pl-3 font-normal">Tags</th>
          </tr>
        </thead>
        <tbody className="font-mono tabular-nums">
          {[...swims]
            .reverse()
            .slice(0, SHOWN)
            .map((swim) => (
              <tr key={swim.activityId} className="border-t border-line">
                <td className="py-2 pr-3 whitespace-nowrap">{swim.date}</td>
                <td className="py-2 pl-2 text-right">
                  {swim.distanceM === null
                    ? "Missing"
                    : `${Math.round(swim.distanceM)} m`}
                </td>
                <td className="py-2 pl-2 text-right">
                  {formatPace(
                    swimPaceSecPer100m(swim.durationSec, swim.distanceM),
                  )}
                </td>
                <td className="py-2 pl-3 font-sans">
                  {swim.tags.join(", ") || (
                    <span className="text-muted">None</span>
                  )}
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
