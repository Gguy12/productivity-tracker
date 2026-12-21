import type { ChangeEvent } from "react";

const FIELD =
  "w-full rounded-md border border-line bg-bg px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-text";

type FieldProps = {
  label: string;
  value: string;
  maxLength: number;
  placeholder?: string;
  onChange: (value: string) => void;
};

const changed =
  (onChange: (value: string) => void) =>
  (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    onChange(event.target.value);
  };

export function TextField({
  label,
  value,
  maxLength,
  placeholder,
  onChange,
}: FieldProps) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <input
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={changed(onChange)}
        className={`min-h-11 ${FIELD}`}
      />
    </label>
  );
}

export function TextArea({
  label,
  value,
  maxLength,
  placeholder,
  onChange,
}: FieldProps) {
  return (
    <div className="flex flex-col gap-1">
      <label className="flex flex-col gap-1 text-sm">
        {label}
        <textarea
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          rows={3}
          onChange={changed(onChange)}
          className={FIELD}
        />
      </label>
      <span
        aria-hidden="true"
        className="self-end font-mono text-xs text-muted tabular-nums"
      >
        {value.length}/{maxLength}
      </span>
    </div>
  );
}

/** A button that stays pressed, for chips and verdicts. */
export function Chip({
  label,
  pressed,
  onToggle,
}: {
  label: string;
  pressed: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onToggle}
      className={`min-h-11 rounded-full border px-4 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text ${
        pressed
          ? "border-protocol bg-protocol/15 font-semibold text-text"
          : "border-line text-muted hover:text-text"
      }`}
    >
      {label}
    </button>
  );
}
