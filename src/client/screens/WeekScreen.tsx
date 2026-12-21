import { WEEK_END_HASH, WEEK_START_HASH } from "../tabs";
import { WeekBoard } from "./WeekBoard";
import { WeekEndScreen } from "./WeekEndScreen";
import { WeekStartScreen } from "./WeekStartScreen";

type Section = "days" | "kickoff" | "wrapup";

// "#start" and "#end" are the addresses from before the rename.
function sectionOf(hash: string): Section {
  if (hash === WEEK_END_HASH || hash === "#end") return "wrapup";
  if (hash === WEEK_START_HASH || hash === "#start") return "kickoff";
  return "days";
}

/** The Week tab: the 7 days with the plan and calendar, then the two weekly questionnaires, one at a time. */
export function WeekScreen({ hash }: { hash: string }) {
  const section = sectionOf(hash);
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
        {link("#week", "Days", section === "days")}
        {link(WEEK_START_HASH, "Kickoff", section === "kickoff")}
        {link(WEEK_END_HASH, "Wrap-Up", section === "wrapup")}
      </nav>
      {section === "days" && (
        <>
          <h1 className="sr-only">This week</h1>
          <WeekBoard />
        </>
      )}
      {section === "kickoff" && <WeekStartScreen />}
      {section === "wrapup" && <WeekEndScreen />}
    </div>
  );
}
