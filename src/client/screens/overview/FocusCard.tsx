import { ROCK_AREAS, type WeekPlan } from "../../../core/week";

const AREA_LABELS: Record<(typeof ROCK_AREAS)[number], string> = {
  work: "Work or study",
  training: "Training and fuel",
  personal: "Personal",
};

export function FocusCard({
  plan,
  onToggleRock,
}: {
  plan: WeekPlan | null;
  onToggleRock: (index: 0 | 1 | 2, done: boolean) => void;
}) {
  if (plan === null || plan.bigRocks.every((r) => r.text.trim() === "")) {
    return (
      <p className="text-sm text-muted">
        No plan for this week yet.{" "}
        <a href="#start" className="text-text underline">
          Plan the week
        </a>{" "}
        to set your 3 big rocks.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-1">
        {plan.bigRocks.map((rock, i) => (
          <li key={rock.area}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={rock.done}
                onChange={(event) => {
                  onToggleRock(i as 0 | 1 | 2, event.target.checked);
                }}
                className="size-5 accent-protocol"
              />
              <span className="flex flex-col">
                <span className="text-xs text-muted uppercase">
                  {AREA_LABELS[rock.area]}
                </span>
                <span className={rock.done ? "text-muted line-through" : ""}>
                  {rock.text || "Not set"}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {plan.ifThenRules.length > 0 && (
        <ul className="flex flex-col gap-2 border-t border-line pt-3 text-sm">
          {plan.ifThenRules.map((rule) => (
            <li key={rule.ifCue}>
              <span className="text-muted">If</span> {rule.ifCue},{" "}
              <span className="text-muted">then</span> {rule.thenAction}.
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
