const WIDTH = 120;
const HEIGHT = 28;
const PAD = 3;

/** A 14-day trend line with no axes. The numbers beside it carry the values, so it is hidden from screen readers. */
export function Sparkline({
  values,
  strokeClass,
}: {
  values: (number | null)[];
  strokeClass: string;
}) {
  const known = values.filter((v): v is number => v !== null);
  if (known.length < 2)
    return <p className="text-xs text-muted">Not enough data for a trend</p>;
  const min = Math.min(...known);
  const max = Math.max(...known);
  const span = max - min || 1;
  const x = (i: number) => PAD + (i / (values.length - 1)) * (WIDTH - 2 * PAD);
  const y = (v: number) =>
    HEIGHT - PAD - ((v - min) / span) * (HEIGHT - 2 * PAD);
  const d = values.reduce<string>((path, v, i) => {
    if (v === null) return path;
    const startsSegment = i === 0 || values[i - 1] === null;
    return `${path}${startsSegment ? "M" : "L"}${x(i)},${y(v)}`;
  }, "");
  const lastIndex = values.findLastIndex((v) => v !== null);
  const last = values[lastIndex];
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="h-7 w-full max-w-40"
    >
      <path
        d={d}
        fill="none"
        className={strokeClass}
        strokeWidth="2"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {last !== null && last !== undefined && (
        <circle
          cx={x(lastIndex)}
          cy={y(last)}
          r="2.5"
          className={`fill-surface ${strokeClass}`}
          strokeWidth="2"
        />
      )}
    </svg>
  );
}
