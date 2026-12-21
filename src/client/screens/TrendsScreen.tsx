import { ChangesScreen } from "./ChangesScreen";
import { HeartScreen } from "./HeartScreen";
import { LiftsScreen } from "./LiftsScreen";

/** What is changing against the owner's usual weeks, then lifting progress, then heart and recovery. */
export function TrendsScreen() {
  return (
    <div className="flex flex-col gap-10">
      <ChangesScreen />
      <LiftsScreen />
      <HeartScreen />
    </div>
  );
}
