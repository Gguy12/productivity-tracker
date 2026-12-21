import { CircleUser } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Brand } from "./Brand";
import { AccountScreen } from "./screens/AccountScreen";
import { NotBuiltScreen } from "./screens/NotBuiltScreen";
import { LiftsScreen } from "./screens/LiftsScreen";
import { OverviewScreen } from "./screens/OverviewScreen";
import { WeekEndScreen } from "./screens/WeekEndScreen";
import { WeekStartScreen } from "./screens/WeekStartScreen";
import { TABS, tabFromHash, type Tab } from "./tabs";

const ACCOUNT_HASH = "#account";

function useHash(): string {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onHashChange = () => {
      setHash(window.location.hash);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
    };
  }, []);
  return hash;
}

const reloadPage = () => {
  window.location.reload();
};

export function App() {
  const hash = useHash();
  const onAccount = hash === ACCOUNT_HASH;
  const tab = tabFromHash(hash);

  return (
    <div className="min-h-dvh lg:flex">
      <Sidebar current={onAccount ? null : tab} onAccount={onAccount} />
      <div className="flex-1">
        <header className="border-b border-line pt-[env(safe-area-inset-top)] lg:hidden">
          <div className="mx-auto flex max-w-xl items-center justify-between px-5 py-2">
            <Brand />
            <AccountLink active={onAccount} />
          </div>
        </header>
        <main className="mx-auto max-w-xl px-5 pt-6 pb-[calc(theme(spacing.24)+env(safe-area-inset-bottom))] lg:max-w-5xl lg:px-8 lg:pb-8">
          {onAccount ? <AccountScreen reload={reloadPage} /> : <TabScreen tab={tab} />}
        </main>
      </div>
      <BottomTabBar current={onAccount ? null : tab} />
    </div>
  );
}

const BUILT_SCREENS: Record<string, () => ReactNode> = {
  overview: () => <OverviewScreen />,
  lifts: () => <LiftsScreen />,
  start: () => <WeekStartScreen />,
  end: () => <WeekEndScreen />,
};

function TabScreen({ tab }: { tab: Tab }) {
  const screen = BUILT_SCREENS[tab.id];
  return screen ? screen() : <NotBuiltScreen tab={tab} />;
}

function AccountLink({ active, withLabel = false }: { active: boolean; withLabel?: boolean }) {
  return (
    <a
      href={ACCOUNT_HASH}
      aria-label={withLabel ? undefined : "Account"}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-11 min-w-11 items-center justify-center gap-3 rounded-md px-3 text-sm focus-visible:outline-2 focus-visible:outline-text ${
        withLabel ? "lg:justify-start" : ""
      } ${active ? "font-semibold text-text" : "text-muted hover:text-text"}`}
    >
      <CircleUser aria-hidden="true" className="size-5" />
      {withLabel && "Account"}
    </a>
  );
}

function Sidebar({ current, onAccount }: { current: Tab | null; onAccount: boolean }) {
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
          const active = tab.id === current?.id;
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
      <div className="mt-auto">
        <AccountLink active={onAccount} withLabel />
      </div>
    </nav>
  );
}

function BottomTabBar({ current }: { current: Tab | null }) {
  return (
    <nav
      aria-label="Tabs"
      className="fixed inset-x-0 bottom-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto flex max-w-xl">
        {TABS.map((tab) => {
          const active = tab.id === current?.id;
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
