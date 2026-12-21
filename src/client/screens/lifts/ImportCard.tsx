import { useState, type ChangeEvent, type DragEvent } from "react";
import type { ImportResult } from "../../../core/lifts-view";
import { importLiftTrackCsv } from "../../api";

export type ImportState =
  | { kind: "idle" }
  | { kind: "importing" }
  | { kind: "done"; result: ImportResult }
  | { kind: "refused"; error: string }
  | { kind: "failed" };

/** The import result lives with the screen, so it stays visible when the screen's layout changes after an import. */
export function ImportCard({
  state,
  setState,
  onImported,
}: {
  state: ImportState;
  setState: (state: ImportState) => void;
  onImported: () => void;
}) {
  const [dragging, setDragging] = useState(false);

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    setState({ kind: "importing" });
    try {
      const result = await importLiftTrackCsv(await file.text());
      if ("error" in result) {
        setState({ kind: "refused", error: result.error });
        return;
      }
      setState({ kind: "done", result });
      onImported();
    } catch (error) {
      console.error("LiftTrack import failed", error);
      setState({ kind: "failed" });
    }
  };

  return (
    <div
      onDragOver={(event: DragEvent) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => {
        setDragging(false);
      }}
      onDrop={(event: DragEvent) => {
        event.preventDefault();
        setDragging(false);
        void importFile(event.dataTransfer.files[0]);
      }}
      className={`flex flex-col gap-3 rounded-md border border-dashed p-4 ${dragging ? "border-strength bg-strength/10" : "border-line"}`}
    >
      <p className="text-sm text-muted">
        In LiftTrack: Profile, App and data, Export to CSV. Then drop the file
        here or pick it. Importing the same file again adds nothing twice.
      </p>
      <label className="inline-flex min-h-11 cursor-pointer items-center self-start rounded-md border border-line px-6 font-semibold focus-within:outline-2 focus-within:outline-text">
        Import LiftTrack CSV
        <input
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            void importFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </label>
      {state.kind === "importing" && (
        <p role="status" className="text-sm text-muted">
          Importing…
        </p>
      )}
      {state.kind === "done" && (
        <div role="status" className="flex flex-col gap-1 text-sm">
          <p>
            Imported{" "}
            <span className="font-mono tabular-nums">
              {state.result.imported}
            </span>{" "}
            sets.
            {state.result.errorCount > 0 &&
              ` Skipped ${state.result.errorCount} rows:`}
          </p>
          {state.result.errors.length > 0 && (
            <ul className="font-mono text-xs text-warning">
              {state.result.errors.map((error) => (
                <li key={error.line}>
                  Line {error.line}: {error.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {state.kind === "refused" && (
        <p role="alert" className="text-sm text-bad">
          {state.error}. Is it LiftTrack's CSV export?
        </p>
      )}
      {state.kind === "failed" && (
        <p role="alert" className="text-sm text-bad">
          The import didn't reach the server. Check your connection and try
          again.
        </p>
      )}
    </div>
  );
}
