import { useState } from "react";
import {
  MUSCLE_GROUPS,
  type MuscleGroup,
  type TargetBand,
} from "../../../core/lifts";
import type { LiftsView } from "../../../core/lifts-view";
import { saveMuscleGroup, saveTargetBand } from "../../api";

const SELECT =
  "min-h-11 rounded-md border border-line bg-bg px-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-text";
const NUMBER =
  "min-h-11 w-16 rounded-md border border-line bg-bg px-2 text-right font-mono text-sm text-text tabular-nums focus-visible:outline-2 focus-visible:outline-text";

/** The owner's exercise-to-muscle list and weekly set bands. Each change saves on its own. */
export function MuscleSettings({
  view,
  onSaved,
}: {
  view: LiftsView;
  onSaved: () => void;
}) {
  const [error, setError] = useState(false);
  const save = (action: Promise<void>) => {
    action.then(
      () => {
        setError(false);
        onSaved();
      },
      (reason: unknown) => {
        console.error("Saving a lifting setting failed", reason);
        setError(true);
      },
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <p role="alert" className="text-sm text-bad">
          Couldn't save that change. Check your connection.
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {view.muscleGroups.map(({ exerciseName, muscleGroup, guessed }) => (
          <li
            key={exerciseName}
            className="flex items-center justify-between gap-3 text-sm"
          >
            <span>
              {exerciseName}
              {guessed && muscleGroup !== null && (
                <span className="text-xs text-muted"> (guessed)</span>
              )}
            </span>
            <select
              aria-label={`Muscle group for ${exerciseName}`}
              value={muscleGroup ?? ""}
              className={SELECT}
              onChange={(event) => {
                save(
                  saveMuscleGroup(
                    exerciseName,
                    event.target.value as MuscleGroup,
                  ),
                );
              }}
            >
              {muscleGroup === null && <option value="">Choose…</option>}
              {MUSCLE_GROUPS.map((group) => (
                <option key={group} value={group}>
                  {group}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
      <p className="text-sm">Weekly working-set band per muscle group</p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {MUSCLE_GROUPS.map((group) => (
          <BandRow
            key={group}
            group={group}
            band={view.targets[group]}
            onSave={(band) => {
              save(saveTargetBand(group, band));
            }}
          />
        ))}
      </ul>
    </div>
  );
}

function BandRow({
  group,
  band,
  onSave,
}: {
  group: MuscleGroup;
  band: TargetBand;
  onSave: (band: TargetBand) => void;
}) {
  const [minSets, setMinSets] = useState(band.minSets);
  const [maxSets, setMaxSets] = useState(band.maxSets);
  const commit = () => {
    if (
      minSets <= maxSets &&
      (minSets !== band.minSets || maxSets !== band.maxSets)
    )
      onSave({ minSets, maxSets });
  };
  return (
    <li className="flex items-center justify-between gap-2 text-sm">
      <span className="capitalize">{group}</span>
      <span className="flex items-center gap-1">
        <input
          aria-label={`${group} minimum sets`}
          inputMode="numeric"
          className={NUMBER}
          value={minSets}
          onChange={(e) => {
            setMinSets(Number(e.target.value) || 0);
          }}
          onBlur={commit}
        />
        –
        <input
          aria-label={`${group} maximum sets`}
          inputMode="numeric"
          className={NUMBER}
          value={maxSets}
          onChange={(e) => {
            setMaxSets(Number(e.target.value) || 0);
          }}
          onBlur={commit}
        />
      </span>
    </li>
  );
}
