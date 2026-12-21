import { useId } from "react";

const SCORES = [1, 2, 3, 4, 5] as const;

/** A 1 to 5 choice in one tap, as a radio group. */
export function ScorePicker({
  label,
  value,
  onPick,
}: {
  label: string;
  value: number | null;
  onPick: (score: number) => void;
}) {
  const labelId = useId();
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelId}
      className="flex flex-col gap-2"
    >
      <p id={labelId} className="text-sm">
        {label}
      </p>
      <div className="flex gap-2">
        {SCORES.map((score) => {
          const checked = value === score;
          return (
            <button
              key={score}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => {
                onPick(score);
              }}
              className={`min-h-11 flex-1 rounded-full border font-mono text-base tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text ${
                checked
                  ? "border-protocol bg-protocol font-bold text-on-color"
                  : "border-line text-muted hover:text-text"
              }`}
            >
              {score}
            </button>
          );
        })}
      </div>
    </div>
  );
}
