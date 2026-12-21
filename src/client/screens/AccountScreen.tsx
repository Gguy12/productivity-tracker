import { useState } from "react";
import { deleteAllData, signOut } from "../api";
import { ThemeToggle } from "../components/ThemeToggle";
import { browserPushDevice } from "../push-device";
import { LiftTrackCard } from "./LiftTrackCard";
import { RemindersCard } from "./RemindersCard";
import { ScheduleCard } from "./ScheduleCard";
import { CARD, DANGER_BUTTON, SECONDARY_BUTTON } from "../styles";

const CONFIRM_WORD = "DELETE";
const nowMs = () => Date.now();

type DeleteState = "idle" | "deleting" | "deleted" | "failed";

export function AccountScreen({ reload }: { reload: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-bold">Account</h1>
      <LiftTrackCard nowMs={nowMs} />
      <RemindersCard device={browserPushDevice} />
      <ScheduleCard />
      <section aria-labelledby="export-heading" className={CARD}>
        <h2 id="export-heading" className="text-sm font-bold tracking-wide uppercase">
          Your data
        </h2>
        <p className="text-sm text-muted">Download everything the app stores as one JSON file.</p>
        <a href="/api/v1/export" download className={`self-start ${SECONDARY_BUTTON}`}>
          Export all data
        </a>
      </section>
      <DeleteAllData />
      <section aria-labelledby="sign-out-heading" className={CARD}>
        <h2 id="sign-out-heading" className="text-sm font-bold tracking-wide uppercase">
          This device
        </h2>
        <div className="self-start">
          <ThemeToggle />
        </div>
        <button
          type="button"
          className={`self-start ${SECONDARY_BUTTON}`}
          onClick={() => {
            signOut().then(reload, (error: unknown) => {
              console.error("Sign-out failed", error);
            });
          }}
        >
          Sign out
        </button>
      </section>
    </div>
  );
}

function DeleteAllData() {
  const [typed, setTyped] = useState("");
  const [state, setState] = useState<DeleteState>("idle");

  const onDelete = () => {
    setState("deleting");
    deleteAllData().then(
      () => {
        setState("deleted");
        setTyped("");
      },
      (error: unknown) => {
        console.error("Deleting all data failed", error);
        setState("failed");
      },
    );
  };

  return (
    <section aria-labelledby="delete-heading" className={CARD}>
      <h2 id="delete-heading" className="text-sm font-bold tracking-wide uppercase">
        <span className="text-bad">Danger</span> · Delete all data
      </h2>
      <p className="text-sm text-muted">Removes every check-in, set, session and review. This can't be undone, so export first.</p>
      <label className="flex flex-col gap-1 text-sm">
        Type {CONFIRM_WORD} to confirm
        <input
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
          }}
          autoComplete="off"
          className="min-h-11 rounded-md border border-line bg-bg px-3 font-mono text-text focus-visible:outline-2 focus-visible:outline-text"
        />
      </label>
      <button
        type="button"
        onClick={onDelete}
        disabled={typed !== CONFIRM_WORD || state === "deleting"}
        className={`self-start ${DANGER_BUTTON}`}
      >
        Delete all data
      </button>
      {state === "deleted" && (
        <p role="status" className="text-sm text-muted">
          All data deleted.
        </p>
      )}
      {state === "failed" && (
        <p role="alert" className="text-sm text-bad">
          Couldn't delete. Nothing was removed; try again.
        </p>
      )}
    </section>
  );
}
