import { CheckInStrip } from "./CheckInStrip";
import { OverviewInsights } from "./overview/OverviewInsights";
import { TodayScreen } from "./TodayScreen";

export function OverviewScreen() {
  return (
    <div className="flex flex-col gap-6">
      <CheckInStrip />
      <TodayScreen />
      <OverviewInsights />
    </div>
  );
}
