import { ChangesScreen } from "./ChangesScreen";
import { HeartScreen } from "./HeartScreen";
import { LiftsScreen } from "./LiftsScreen";

// Each Trends section has its own address, so a link or reload opens the same one.
const SECTIONS = [
  {
    hash: "#trends",
    label: "Changes",
    // Lifts and Heart have their own page heading; Changes needs one too.
    screen: () => (
      <>
        <h1 className="sr-only">Changes</h1>
        <ChangesScreen />
      </>
    ),
  },
  { hash: "#lifts", label: "Lifts", screen: () => <LiftsScreen /> },
  { hash: "#heart", label: "Heart", screen: () => <HeartScreen /> },
] as const;

/** Trends, one section at a time: what is changing, lifting progress, heart and recovery. */
export function TrendsScreen({ hash }: { hash: string }) {
  const current = SECTIONS.find((section) => section.hash === hash) ?? SECTIONS[0];
  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Trends" className="flex gap-1 rounded-md border border-line bg-surface p-1">
        {SECTIONS.map((section) => (
          <a
            key={section.hash}
            href={section.hash}
            aria-current={section === current ? "page" : undefined}
            className={`flex min-h-11 flex-1 items-center justify-center rounded-md text-sm focus-visible:outline-2 focus-visible:outline-text ${
              section === current ? "bg-protocol/15 font-semibold text-text" : "text-muted hover:text-text"
            }`}
          >
            {section.label}
          </a>
        ))}
      </nav>
      {current.screen()}
    </div>
  );
}
