import { TodayScreen } from "./screens/TodayScreen";

export function App() {
  return (
    <main className="mx-auto min-h-dvh max-w-xl lg:max-w-5xl px-5 pt-[max(theme(spacing.8),env(safe-area-inset-top))] pb-[max(theme(spacing.8),env(safe-area-inset-bottom))]">
      <TodayScreen />
    </main>
  );
}
