import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

export type Series = {
  name: string;
  values: (number | null)[];
  strokeClass: string;
  dashed?: boolean;
  /** Points only, no line: for separate events such as single runs. */
  dotsOnly?: boolean;
};

/** A shaded range behind the lines, such as a personal baseline band. */
export type Band = {
  name: string;
  low: (number | null)[];
  high: (number | null)[];
};
/** A fixed horizontal line, such as a limit. */
export type Reference = { value: number; label: string };

type Props = {
  title: string;
  /** One label per x position (a date), shared by every series. */
  xLabels: string[];
  series: Series[];
  formatY: (value: number) => string;
  /** Extra lines for the tooltip at one x position. */
  describe?: (index: number) => ReactNode;
  /** Positions that get a marker, such as personal records. */
  markers?: Set<number>;
  band?: Band;
  reference?: Reference;
};

const DEFAULT_WIDTH = 640;
const HEIGHT = 220;
const PAD = { top: 12, right: 12, bottom: 24, left: 64 };

/** Draws at the element's real width, so labels keep their true size on a phone instead of shrinking with the SVG. */
function useWidth(fallback: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const element = ref.current;
    // jsdom has no ResizeObserver; the fallback width is fine there.
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0)
        setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);
  return [ref, width] as const;
}

function niceRange(values: number[]): [number, number] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = (max - min) * 0.1 || Math.abs(max) * 0.05 || 1;
  return [min - pad, max + pad];
}

function bandText(
  band: Band,
  i: number,
  formatY: (value: number) => string,
): string {
  const low = band.low[i];
  const high = band.high[i];
  return low === null ||
    low === undefined ||
    high === null ||
    high === undefined
    ? "Missing"
    : `${formatY(low)}–${formatY(high)}`;
}

/** A line chart on one y-axis, with a crosshair tooltip by pointer or arrow keys, and a table view. */
export function LineChart({
  title,
  xLabels,
  series,
  formatY,
  describe,
  markers,
  band,
  reference,
}: Props) {
  const [active, setActive] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const tableId = useId();
  const [boxRef, WIDTH] = useWidth(DEFAULT_WIDTH);
  const isNumber = (v: number | null | undefined): v is number =>
    v !== null && v !== undefined;
  const plotted = series.flatMap((s) => s.values.filter(isNumber));
  const all = [
    ...plotted,
    ...(band ? [...band.low, ...band.high].filter(isNumber) : []),
    ...(reference ? [reference.value] : []),
  ];
  if (plotted.length === 0)
    return <p className="text-sm text-muted">No data in this timeframe.</p>;

  const [yMin, yMax] = niceRange(all);
  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) =>
    PAD.left +
    (xLabels.length === 1 ? plotW / 2 : (i / (xLabels.length - 1)) * plotW);
  const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * plotH;
  const ticks = [
    yMin + (yMax - yMin) * 0.1,
    (yMin + yMax) / 2,
    yMax - (yMax - yMin) * 0.1,
  ];

  const path = (values: (number | null)[]) =>
    values
      .map((v, i) => (v === null ? null : `${x(i)},${y(v)}`))
      .reduce<string>((d, point, i) => {
        if (point === null) return d;
        // A missing value breaks the line, so gaps show as gaps.
        const startsSegment = i === 0 || values[i - 1] === null;
        return `${d}${startsSegment ? "M" : "L"}${point}`;
      }, "");

  // The band is drawn only where both edges are known, as one shape per unbroken stretch.
  const bandPath = (low: (number | null)[], high: (number | null)[]) => {
    const stretches: number[][] = [];
    low.forEach((v, i) => {
      const known = isNumber(v) && isNumber(high[i]);
      const last = stretches.at(-1);
      if (!known) return;
      if (last && last.at(-1) === i - 1) last.push(i);
      else stretches.push([i]);
    });
    return stretches
      .map((idx) => {
        const top = idx.map((i) => `${x(i)},${y(high[i] ?? 0)}`);
        const bottom = [...idx]
          .reverse()
          .map((i) => `${x(i)},${y(low[i] ?? 0)}`);
        return `M${[...top, ...bottom].join("L")}Z`;
      })
      .join("");
  };

  const onPointer = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const svgX = ((event.clientX - box.left) / box.width) * WIDTH;
    const nearest = xLabels.reduce(
      (best, _, i) =>
        Math.abs(x(i) - svgX) < Math.abs(x(best) - svgX) ? i : best,
      0,
    );
    setActive(nearest);
  };
  const onKey = (event: KeyboardEvent<SVGSVGElement>) => {
    const last = xLabels.length - 1;
    if (event.key === "ArrowRight")
      setActive(Math.min(last, (active ?? -1) + 1));
    else if (event.key === "ArrowLeft")
      setActive(Math.max(0, (active ?? last + 1) - 1));
    else return;
    event.preventDefault();
  };

  return (
    <figure className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <figcaption className="text-xs text-muted">{title}</figcaption>
        <button
          type="button"
          aria-expanded={asTable}
          aria-controls={tableId}
          className="min-h-11 text-xs text-muted underline hover:text-text focus-visible:outline-2 focus-visible:outline-text"
          onClick={() => {
            setAsTable(!asTable);
          }}
        >
          {asTable ? "Show chart" : "Show table"}
        </button>
      </div>
      {(series.length > 1 || band || reference) && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          {series.map((s) => (
            <li key={s.name} className="flex items-center gap-2">
              <svg aria-hidden="true" width="16" height="10">
                {s.dotsOnly ? (
                  <circle
                    cx="8"
                    cy="5"
                    r="4"
                    className={`fill-surface ${s.strokeClass}`}
                    strokeWidth="2"
                  />
                ) : (
                  <line
                    x1="0"
                    y1="5"
                    x2="16"
                    y2="5"
                    className={s.strokeClass}
                    strokeWidth="2"
                    strokeDasharray={s.dashed ? "4 3" : undefined}
                  />
                )}
              </svg>
              {s.name}
            </li>
          ))}
          {band && (
            <li className="flex items-center gap-2">
              <svg aria-hidden="true" width="16" height="10">
                <rect width="16" height="10" rx="2" className="fill-text/10" />
              </svg>
              {band.name}
            </li>
          )}
          {reference && (
            <li className="flex items-center gap-2">
              <svg aria-hidden="true" width="16" height="10">
                <line
                  x1="0"
                  y1="5"
                  x2="16"
                  y2="5"
                  className="stroke-warning"
                  strokeWidth="1"
                  strokeDasharray="2 2"
                />
              </svg>
              {reference.label}
            </li>
          )}
        </ul>
      )}
      {asTable ? (
        <div id={tableId} className="max-h-64 overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-muted">
              <tr>
                <th className="py-1 font-normal">Date</th>
                {series.map((s) => (
                  <th key={s.name} className="py-1 text-right font-normal">
                    {s.name}
                  </th>
                ))}
                {band && (
                  <th className="py-1 text-right font-normal">{band.name}</th>
                )}
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {xLabels.map((label, i) => (
                <tr key={label} className="border-t border-line">
                  <td className="py-1">{label}</td>
                  {series.map((s) => {
                    const v = s.values[i];
                    return (
                      <td key={s.name} className="py-1 text-right">
                        {v === null || v === undefined ? "Missing" : formatY(v)}
                      </td>
                    );
                  })}
                  {band && (
                    <td className="py-1 text-right">
                      {bandText(band, i, formatY)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={boxRef} className="relative">
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            role="img"
            aria-label={`${title}. Use the arrow keys to read each point.`}
            tabIndex={0}
            className="w-full touch-pan-y focus-visible:outline-2 focus-visible:outline-text"
            onPointerMove={onPointer}
            onPointerDown={onPointer}
            onPointerLeave={() => {
              setActive(null);
            }}
            onKeyDown={onKey}
            onBlur={() => {
              setActive(null);
            }}
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={PAD.left}
                  x2={WIDTH - PAD.right}
                  y1={y(tick)}
                  y2={y(tick)}
                  className="stroke-line"
                  strokeWidth="1"
                />
                <text
                  x={PAD.left - 6}
                  y={y(tick)}
                  textAnchor="end"
                  dominantBaseline="middle"
                  className="fill-muted font-mono text-xs"
                >
                  {formatY(tick)}
                </text>
              </g>
            ))}
            <text
              x={PAD.left}
              y={HEIGHT - 6}
              className="fill-muted font-mono text-xs"
            >
              {xLabels[0]}
            </text>
            <text
              x={WIDTH - PAD.right}
              y={HEIGHT - 6}
              textAnchor="end"
              className="fill-muted font-mono text-xs"
            >
              {xLabels.at(-1)}
            </text>
            {band && (
              <path
                d={bandPath(band.low, band.high)}
                className="fill-text/10"
              />
            )}
            {reference && (
              <line
                x1={PAD.left}
                x2={WIDTH - PAD.right}
                y1={y(reference.value)}
                y2={y(reference.value)}
                className="stroke-warning"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
            )}
            {active !== null && (
              <line
                x1={x(active)}
                x2={x(active)}
                y1={PAD.top}
                y2={PAD.top + plotH}
                className="stroke-muted"
                strokeWidth="1"
              />
            )}
            {series.map((s) => (
              <g key={s.name}>
                {!s.dotsOnly && (
                  <path
                    d={path(s.values)}
                    fill="none"
                    className={s.strokeClass}
                    strokeWidth="2"
                    strokeLinejoin="round"
                    strokeDasharray={s.dashed ? "6 4" : undefined}
                  />
                )}
                {s.values.map((v, i) =>
                  v !== null &&
                  (s.dotsOnly ||
                    markers?.has(i) ||
                    active === i ||
                    s.values.length === 1) ? (
                    <circle
                      key={i}
                      cx={x(i)}
                      cy={y(v)}
                      r="4"
                      className={`fill-surface ${s.strokeClass}`}
                      strokeWidth="2"
                    />
                  ) : null,
                )}
              </g>
            ))}
          </svg>
          {active !== null && (
            <div
              role="status"
              className="pointer-events-none absolute top-0 max-w-[60%] rounded-md border border-line bg-bg px-3 py-2 text-xs shadow-lg"
              // Sits on the side away from the crosshair, so it never covers the point being read.
              style={
                x(active) > WIDTH / 2
                  ? { left: PAD.left }
                  : { right: PAD.right }
              }
            >
              <p className="font-mono text-muted">{xLabels[active]}</p>
              {series.map((s) => {
                const v = s.values[active];
                // A dots-only series has no value between its events, so there is nothing to say.
                if (s.dotsOnly && !isNumber(v)) return null;
                return (
                  <p key={s.name} className="font-mono tabular-nums">
                    {series.length > 1 ? `${s.name}: ` : ""}
                    {v === null || v === undefined ? "Missing" : formatY(v)}
                  </p>
                );
              })}
              {band && (
                <p className="font-mono text-muted tabular-nums">
                  {band.name}: {bandText(band, active, formatY)}
                </p>
              )}
              {describe?.(active)}
            </div>
          )}
        </div>
      )}
    </figure>
  );
}
