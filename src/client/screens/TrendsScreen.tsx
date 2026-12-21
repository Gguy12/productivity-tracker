import { HeartScreen } from "./HeartScreen";
import { LiftsScreen } from "./LiftsScreen";

/** The detail behind Home's signals: lifting progress, then heart and recovery. */
export function TrendsScreen() {
  return (
    <div className="flex flex-col gap-10">
      <LiftsScreen />
      <HeartScreen />
    </div>
  );
}
