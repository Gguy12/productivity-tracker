import type { LeadLag } from "../../../core/overview";
import { CARD } from "../../styles";
import { Sparkline } from "./Sparkline";

export type LeadLagSpec = {
  id: string;
  domain: string;
  title: string;
  /** Tailwind classes for this area's colour: text, line and bar. */
  textClass: string;
  strokeClass: string;
  barClass: string;
  card: LeadLag;
  formatLag: (value: number) => string;
  lagNote: (card: LeadLag) => string | null;
  leadLabel: string;
  leadUnit: string;
};

function LeadBar({
  done,
  target,
  label,
  unit,
  barClass,
}: {
  done: number;
  target: number | null;
  label: string;
  unit: string;
  barClass: string;
}) {
  const pct = target ? Math.min(100, (done / target) * 100) : 0;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-muted">{label}</span>
        <span className="font-mono whitespace-nowrap tabular-nums">
          {done}
          {target !== null && ` / ${target}`} {unit}
        </span>
      </div>
      {target !== null && (
        <div
          role="progressbar"
          aria-label={label}
          aria-valuenow={done}
          aria-valuemin={0}
          aria-valuemax={target}
          className="h-1.5 rounded-full bg-line"
        >
          <div
            className={`h-full rounded-full ${barClass}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </div>
  );
}

function LeadLagCard({ spec }: { spec: LeadLagSpec }) {
  const { card } = spec;
  const note = spec.lagNote(card);
  const headingId = `${spec.id}-heading`;
  return (
    <section aria-labelledby={headingId} className={CARD}>
      <h2 id={headingId} className="text-xs font-bold tracking-wide uppercase">
        <span className={spec.textClass}>{spec.domain}</span> · {spec.title}
      </h2>
      <div>
        <p
          className={`font-mono text-lg font-bold tabular-nums ${card.lag.value === null ? "text-muted" : spec.textClass}`}
        >
          {card.lag.value === null ? "Missing" : spec.formatLag(card.lag.value)}
        </p>
        {note && (
          <p className="font-mono text-xs text-muted tabular-nums">{note}</p>
        )}
      </div>
      <Sparkline values={card.spark} strokeClass={spec.strokeClass} />
      <LeadBar
        done={card.lead.done}
        target={card.lead.target}
        label={spec.leadLabel}
        unit={spec.leadUnit}
        barClass={spec.barClass}
      />
    </section>
  );
}

export function LeadLagCards({ specs }: { specs: LeadLagSpec[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {specs.map((spec) => (
        <LeadLagCard key={spec.id} spec={spec} />
      ))}
    </div>
  );
}
