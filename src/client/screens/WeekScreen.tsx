import { WEEK_END_HASH, WEEK_START_HASH } from "../tabs";
import { WeekEndScreen } from "./WeekEndScreen";
import { WeekStartScreen } from "./WeekStartScreen";

/** The two weekly questionnaires, one at a time. Week end opens from its own address, Week start otherwise. */
export function WeekScreen({ hash }: { hash: string }) {
  const showEnd = hash === WEEK_END_HASH;
  const link = (href: string, label: string, current: boolean) => (
    <a
      href={href}
      aria-current={current ? "page" : undefined}
      className={`flex min-h-11 flex-1 items-center justify-center rounded-md text-sm focus-visible:outline-2 focus-visible:outline-text ${
        current ? "bg-protocol/15 font-semibold text-text" : "text-muted hover:text-text"
      }`}
    >
      {label}
    </a>
  );
  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Week" className="flex gap-1 rounded-md border border-line bg-surface p-1">
        {link(WEEK_START_HASH, "Week start", !showEnd)}
        {link(WEEK_END_HASH, "Week end", showEnd)}
      </nav>
      {showEnd ? <WeekEndScreen /> : <WeekStartScreen />}
    </div>
  );
}
