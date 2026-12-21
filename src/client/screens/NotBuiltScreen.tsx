import type { Tab } from "../tabs";

export function NotBuiltScreen({ tab }: { tab: Tab }) {
  return (
    <section className="flex flex-col gap-3 rounded-md border border-line bg-surface p-5">
      <h1 className="text-lg font-bold">{tab.title}</h1>
      <p className="text-sm text-muted">
        Not built yet. This screen comes in roadmap milestone {tab.milestone}.
      </p>
    </section>
  );
}
