import { CheckInStrip } from "./CheckInStrip";
import { TodayScreen } from "./TodayScreen";

export function OverviewScreen() {
  return (
    <div className="flex flex-col gap-6">
      <CheckInStrip />
      <TodayScreen />
    </div>
  );
}
