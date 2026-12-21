import { useEffect, useState, type ReactNode } from "react";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "../styles";
import { SyncNote, type SyncState } from "./SyncNote";

export type WizardStep = { title: string; content: ReactNode };

function formatElapsed(elapsedSec: number): string {
  return `${Math.floor(elapsedSec / 60)}:${String(elapsedSec % 60).padStart(2, "0")}`;
}

function ElapsedTimer({ targetMin }: { targetMin: number }) {
  const [startedAt] = useState(() => Date.now());
  const [elapsedSec, setElapsedSec] = useState(0);
  useEffect(() => {
    const id = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => {
      clearInterval(id);
    };
  }, [startedAt]);
  const over = elapsedSec > targetMin * 60;
  return (
    <p
      aria-label={`Time spent ${formatElapsed(elapsedSec)}, target under ${targetMin} minutes`}
      className={`rounded-md border px-3 py-1 font-mono text-xs whitespace-nowrap tabular-nums ${over ? "border-warning/40 text-warning" : "border-line text-muted"}`}
    >
      {formatElapsed(elapsedSec)} / &lt;{targetMin}:00
    </p>
  );
}

/** One focused column of 4 steps: one at a time, a progress bar, and a timer against the time budget. */
export function Wizard({
  domain,
  title,
  subtitle,
  steps,
  targetMin,
  sync,
  notice,
  finish,
}: {
  domain: string;
  title: string;
  subtitle: string;
  steps: WizardStep[];
  targetMin: number;
  sync: SyncState;
  notice?: ReactNode;
  /** The last step's button. As a function it can send the owner back to a step by its title. */
  finish: ReactNode | ((goTo: (title: string) => void) => ReactNode);
}) {
  const [index, setIndex] = useState(0);
  const step = steps[index];
  const last = index === steps.length - 1;
  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-5">
      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-base font-bold tracking-wide uppercase">
            <span className="text-protocol">{domain}</span> · {title}
          </h1>
          <p className="text-xs tracking-wide text-muted uppercase">{subtitle}</p>
        </div>
        <ElapsedTimer targetMin={targetMin} />
      </header>
      {notice}
      <ol aria-label="Steps" className="grid grid-cols-4 gap-2">
        {steps.map((s, i) => (
          <li key={s.title} aria-current={i === index ? "step" : undefined}>
            <span className={`block h-1 rounded-full ${i <= index ? "bg-protocol" : "bg-line"}`} />
            <span className="sr-only">
              Step {i + 1}: {s.title}
            </span>
          </li>
        ))}
      </ol>
      {step && (
        <section aria-labelledby="step-heading" className="flex flex-col gap-4 rounded-md border border-line bg-surface p-5">
          <h2 id="step-heading" className="text-sm font-bold tracking-wide uppercase">
            <span className="font-mono text-muted tabular-nums">
              {index + 1}/{steps.length}
            </span>{" "}
            · {step.title}
          </h2>
          {step.content}
        </section>
      )}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          className={SECONDARY_BUTTON}
          disabled={index === 0}
          onClick={() => {
            setIndex(index - 1);
          }}
        >
          Back
        </button>
        <SyncNote state={sync} />
        {last ? (
          typeof finish === "function" ? finish((title) => { setIndex(Math.max(0, steps.findIndex((s) => s.title === title))); }) : finish
        ) : (
          <button
            type="button"
            className={PRIMARY_BUTTON}
            onClick={() => {
              setIndex(index + 1);
            }}
          >
            Next
          </button>
        )}
      </div>
    </div>
  );
}
