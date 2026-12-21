import { CircleUser, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Brand } from "./Brand";
import { SyncStatusNote } from "./components/SyncStatusNote";
import { ThemeToggle } from "./components/ThemeToggle";
import { AccountScreen } from "./screens/AccountScreen";
import { focusCheckIn } from "./screens/CheckInStrip";
import { HeartScreen } from "./screens/HeartScreen";
import { LiftsScreen } from "./screens/LiftsScreen";
import { OverviewScreen } from "./screens/OverviewScreen";
import { WeekEndScreen } from "./screens/WeekEndScreen";
import { WeekStartScreen } from "./screens/WeekStartScreen";
import { shortcutHash } from "./shortcuts";
import { CHECKIN_HASH, TABS, tabFromHash, type Tab, type TabId } from "./tabs";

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

function useShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const hash = shortcutHash(event);
      if (hash === null) return;
      event.preventDefault();
      window.location.hash = hash;
      // Already on Overview, the check-in is on screen and can take focus now.
      if (hash === CHECKIN_HASH) focusCheckIn();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);
}

const SIDEBAR_KEY = "sidebar";

function useCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem(SIDEBAR_KEY) === "collapsed",
  );
  const toggle = () => {
    setCollapsed((was) => {
      localStorage.setItem(SIDEBAR_KEY, was ? "open" : "collapsed");
      return !was;
    });
  };
  return [collapsed, toggle];
}

const nowMs = () => Date.now();

const reloadPage = () => {
  window.location.reload();
};

export function App() {
  const hash = useHash();
  const onAccount = hash === ACCOUNT_HASH;
  const tab = tabFromHash(hash);
  useShortcuts();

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
          {onAccount ? (
            <AccountScreen reload={reloadPage} />
          ) : (
            <TabScreen tab={tab} />
          )}
        </main>
      </div>
      <BottomTabBar current={onAccount ? null : tab} />
    </div>
  );
}

const SCREENS: Record<TabId, () => ReactNode> = {
  overview: () => <OverviewScreen />,
  lifts: () => <LiftsScreen />,
  heart: () => <HeartScreen />,
  start: () => <WeekStartScreen />,
  end: () => <WeekEndScreen />,
};

function TabScreen({ tab }: { tab: Tab }) {
  return SCREENS[tab.id]();
}

function AccountLink({
  active,
  withLabel = false,
}: {
  active: boolean;
  withLabel?: boolean;
}) {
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

function Sidebar({
  current,
  onAccount,
}: {
  current: Tab | null;
  onAccount: boolean;
}) {
  const [collapsed, toggle] = useCollapsed();
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <nav
      aria-label="Main"
      className={`sticky top-0 hidden h-dvh shrink-0 flex-col gap-6 border-r border-line bg-surface px-3 py-5 lg:flex ${
        collapsed ? "w-[72px]" : "w-[220px]"
      }`}
    >
      <div
        className={`flex items-center gap-2 ${collapsed ? "flex-col" : "justify-between pl-2"}`}
      >
        {!collapsed && <Brand />}
        <button
          type="button"
          aria-label={collapsed ? "Expand menu" : "Collapse menu"}
          onClick={toggle}
          className="flex min-h-11 min-w-11 items-center justify-center rounded-md text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-text"
        >
          <ToggleIcon aria-hidden="true" className="size-5" />
        </button>
      </div>
      <ul className="flex flex-col gap-1">
        {TABS.map((tab, index) => {
          const active = tab.id === current?.id;
          const Icon = tab.icon;
          return (
            <li key={tab.id}>
              <a
                href={`#${tab.id}`}
                aria-current={active ? "page" : undefined}
                aria-label={collapsed ? tab.label : undefined}
                title={collapsed ? `${tab.label} (${index + 1})` : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-md px-3 text-sm focus-visible:outline-2 focus-visible:outline-text ${
                  active
                    ? "bg-protocol/15 font-semibold text-text"
                    : "text-muted hover:text-text"
                }`}
              >
                <Icon
                  aria-hidden="true"
                  className={`size-5 shrink-0 ${active ? "text-protocol" : ""}`}
                />
                {!collapsed && tab.label}
              </a>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto flex flex-col gap-3">
        {!collapsed && <SyncStatusNote nowMs={nowMs} />}
        <ThemeToggle showLabel={!collapsed} />
        <AccountLink active={onAccount} withLabel={!collapsed} />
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
