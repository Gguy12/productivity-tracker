import { TodayScreen } from "./screens/TodayScreen";

export function App() {
  return (
    <div className="min-h-dvh pb-[env(safe-area-inset-bottom)]">
      <header className="border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-xl items-center gap-2 px-5 py-4 lg:max-w-5xl">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 fill-text">
            <path d="M12 2 22 21h-6l-4-8-4 8H2z" />
          </svg>
          <span className="text-base font-bold tracking-wide uppercase">Productivity Tracker</span>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-5 py-6 lg:max-w-5xl">
        <TodayScreen />
      </main>
    </div>
  );
}
