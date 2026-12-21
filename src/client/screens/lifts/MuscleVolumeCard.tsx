import {
  MUSCLE_GROUPS,
  muscleStatus,
  workingSetsByMuscle,
  type LiftSet,
  type MuscleGroup,
  type TargetBand,
} from "../../../core/lifts";

const LABELS: Record<MuscleGroup, string> = {
  chest: "Chest",
  back: "Back",
  quads: "Quads",
  hamstrings: "Hamstrings",
  delts: "Delts",
  biceps: "Biceps (direct)",
  triceps: "Triceps (direct)",
  core: "Core",
};

const STATUS = {
  under: { bar: "bg-muted", text: "Under" },
  in: { bar: "bg-strength", text: "In range" },
  over: { bar: "bg-warning", text: "Over: junk volume?" },
} as const;

type Props = {
  sets: LiftSet[];
  groupOf: Partial<Record<string, MuscleGroup>>;
  targets: Record<MuscleGroup, TargetBand>;
  today: string;
};

export function MuscleVolumeCard({ sets, groupOf, targets, today }: Props) {
  const volume = workingSetsByMuscle(sets, groupOf, today);
  const scaleMax =
    Math.max(
      ...MUSCLE_GROUPS.map((g) =>
        Math.max(volume.setsByGroup[g], targets[g].maxSets),
      ),
    ) * 1.1;
  const pct = (sets: number) => `${(sets / scaleMax) * 100}%`;
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {MUSCLE_GROUPS.map((group) => {
          const sets = volume.setsByGroup[group];
          const band = targets[group];
          const status = STATUS[muscleStatus(sets, band)];
          return (
            <li
              key={group}
              className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 text-sm sm:grid-cols-[8rem_1fr_7rem]"
            >
              <span>{LABELS[group]}</span>
              <span
                className="relative col-span-2 row-start-2 h-4 rounded-sm bg-bg/40 sm:col-span-1 sm:col-start-2 sm:row-start-1"
                aria-hidden="true"
              >
                <span
                  className="absolute inset-y-0 rounded-sm bg-strength/15"
                  style={{
                    left: pct(band.minSets),
                    width: pct(band.maxSets - band.minSets),
                  }}
                />
                <span
                  className={`absolute inset-y-1 left-0 rounded-sm ${status.bar}`}
                  style={{ width: pct(sets) }}
                />
              </span>
              <span className="text-right font-mono text-xs tabular-nums sm:col-start-3 sm:row-start-1">
                {sets} / {band.minSets}–{band.maxSets}
                <span className="block font-sans text-muted">
                  {status.text}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      {volume.setsWithoutRpe > 0 && (
        <p className="text-xs text-muted">
          {volume.setsWithoutRpe} working sets have no RPE, so they aren't
          counted.
        </p>
      )}
      {volume.unmappedExercises.length > 0 && (
        <p className="text-xs text-warning">
          No muscle group yet: {volume.unmappedExercises.join(", ")}. Set it
          under Muscle groups below.
        </p>
      )}
    </div>
  );
}
