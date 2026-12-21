import { Minus, Plus } from "lucide-react";
import { useId, type ReactNode } from "react";

const STEP_BUTTON =
  "flex size-11 items-center justify-center rounded-md border border-line text-muted hover:text-text disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-text";

/** A whole-number counter with − and + buttons, kept between min and max. */
export function Stepper({
  label,
  value,
  min = 0,
  max,
  onChange,
}: {
  label: ReactNode;
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const labelId = useId();
  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className="flex items-center justify-between gap-3"
    >
      <span id={labelId} className="text-sm">
        {label}
      </span>
      <span className="flex items-center gap-2">
        <button
          type="button"
          aria-label="One less"
          disabled={value <= min}
          className={STEP_BUTTON}
          onClick={() => {
            onChange(value - 1);
          }}
        >
          <Minus aria-hidden="true" className="size-4" />
        </button>
        <span className="w-10 text-center font-mono text-base font-bold tabular-nums">
          {value}
        </span>
        <button
          type="button"
          aria-label="One more"
          disabled={value >= max}
          className={STEP_BUTTON}
          onClick={() => {
            onChange(value + 1);
          }}
        >
          <Plus aria-hidden="true" className="size-4" />
        </button>
      </span>
    </div>
  );
}
