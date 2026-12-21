import { useEffect, useState } from "react";
import { NotBuiltScreen } from "./screens/NotBuiltScreen";
import { TodayScreen } from "./screens/TodayScreen";
import { TABS, tabFromHash, type Tab } from "./tabs";

function useCurrentTab(): Tab {
  const [tab, setTab] = useState(() => tabFromHash(window.location.hash));
  useEffect(() => {
    const onHashChange = () => {
      setTab(tabFromHash(window.location.hash));
    };
    window.addEventListener("hashchange", onHashChange);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
    };
  }, []);
  return tab;
}

export function App() {
  const tab = useCurrentTab();

  return (
    <div className="min-h-dvh lg:flex">
      <Sidebar current={tab} />
      <div className="flex-1">
        <header className="border-b border-line pt-[env(safe-area-inset-top)] lg:hidden">
          <div className="mx-auto max-w-xl px-5 py-4">
            <Brand />
          </div>
        </header>
        <main className="mx-auto max-w-xl px-5 pt-6 pb-[calc(theme(spacing.24)+env(safe-area-inset-bottom))] lg:max-w-5xl lg:px-8 lg:pb-8">
          {tab.milestone === null ? <TodayScreen /> : <NotBuiltScreen tab={tab} />}
        </main>
      </div>
      <BottomTabBar current={tab} />
    </div>
  );
}

function Brand() {
  return (
    <span className="flex items-center gap-2">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 fill-text">
        <path d="M12 2 22 21h-6l-4-8-4 8H2z" />
      </svg>
      <span className="text-base font-bold tracking-wide uppercase">Productivity Tracker</span>
    </span>
  );
}

function Sidebar({ current }: { current: Tab }) {
  return (
    <nav
      aria-label="Main"
      className="sticky top-0 hidden h-dvh w-[220px] shrink-0 flex-col gap-6 border-r border-line bg-surface px-3 py-5 lg:flex"
    >
      <div className="px-2">
        <Brand />
      </div>
      <ul className="flex flex-col gap-1">
        {TABS.map((tab) => {
          const active = tab.id === current.id;
          const Icon = tab.icon;
          return (
            <li key={tab.id}>
              <a
                href={`#${tab.id}`}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-md px-3 text-sm focus-visible:outline-2 focus-visible:outline-text ${
                  active ? "bg-protocol/15 font-semibold text-text" : "text-muted hover:text-text"
                }`}
              >
                <Icon aria-hidden="true" className={`size-5 ${active ? "text-protocol" : ""}`} />
                {tab.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function BottomTabBar({ current }: { current: Tab }) {
  return (
    <nav
      aria-label="Tabs"
      className="fixed inset-x-0 bottom-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto flex max-w-xl">
        {TABS.map((tab) => {
          const active = tab.id === current.id;
          const Icon = tab.icon;
          return (
            <li key={tab.id} className="flex-1">
              <a
                href={`#${tab.id}`}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 text-xs focus-visible:outline-2 focus-visible:outline-text ${
                  active ? "font-semibold text-protocol" : "text-muted"
                }`}
              >
                <Icon aria-hidden="true" className="size-5" />
                {tab.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
