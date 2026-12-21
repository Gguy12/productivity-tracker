import { useState } from "react";
import { describeSlot, type Suggestion } from "../../core/calendar";
import type { CalendarWeek } from "../../core/calendar-view";
import {
  addCalendarEvent,
  disconnectCalendar,
  fetchCalendarWeek,
} from "../api";
import { Card } from "../components/Card";
import { RemoteStatus, useRemote } from "../components/useRemote";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "../styles";

const CONNECT_URL = "/api/v1/auth/google/calendar";

type RowState =
  | { kind: "idle" }
  | { kind: "confirming" }
  | { kind: "adding" }
  | { kind: "added"; link: string | null }
  | { kind: "error"; message: string };

function SuggestionRow({
  suggestion,
  timeZone,
}: {
  suggestion: Suggestion;
  timeZone: string;
}) {
  const [state, setState] = useState<RowState>({ kind: "idle" });
  const when = describeSlot(suggestion, timeZone);
  const add = async () => {
    setState({ kind: "adding" });
    const result = await addCalendarEvent(suggestion);
    setState(
      "error" in result
        ? { kind: "error", message: result.error }
        : { kind: "added", link: result.link },
    );
  };
  return (
    <li className="flex flex-col gap-2 border-t border-line py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p>
          <span
            className={`font-semibold ${suggestion.kind === "lift" ? "text-strength" : "text-cardio"}`}
          >
            {suggestion.title}
          </span>{" "}
          <span className="font-mono text-sm tabular-nums">{when}</span>
        </p>
        {state.kind === "idle" && (
          <button
            type="button"
            className={SECONDARY_BUTTON}
            onClick={() => {
              setState({ kind: "confirming" });
            }}
          >
            Add…
          </button>
        )}
        {state.kind === "added" && (
          <p role="status" className="text-sm text-cardio">
            Added
            {state.link && (
              <>
                {" · "}
                <a
                  href={state.link}
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  open
                </a>
              </>
            )}
          </p>
        )}
      </div>
      {(state.kind === "confirming" || state.kind === "adding") && (
        <div className="flex flex-col gap-2 rounded-md border border-protocol/40 bg-protocol/10 p-3 text-sm">
          <p>
            Add <span className="font-semibold">“{suggestion.title}”</span> on{" "}
            <span className="font-mono tabular-nums">{when}</span> to your main
            Google Calendar?
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={state.kind === "adding"}
              className={PRIMARY_BUTTON}
              onClick={() => void add()}
            >
              {state.kind === "adding" ? "Adding…" : "Add this event"}
            </button>
            <button
              type="button"
              disabled={state.kind === "adding"}
              className={SECONDARY_BUTTON}
              onClick={() => {
                setState({ kind: "idle" });
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {state.kind === "error" && (
        <p role="alert" className="text-sm text-bad">
          {state.message}
        </p>
      )}
    </li>
  );
}

function ConnectLink({ label }: { label: string }) {
  return (
    <a href={CONNECT_URL} className={`self-start ${PRIMARY_BUTTON}`}>
      {label}
    </a>
  );
}

/** Suggests this week's workouts in free time, and adds each only after the owner confirms that exact event. */
export function CalendarCard({
  linkFailed = new URLSearchParams(window.location.search).get("calendar") ===
    "failed",
}: {
  linkFailed?: boolean;
}) {
  const { state, reload } = useRemote(fetchCalendarWeek, "calendar");
  const [disconnectFailed, setDisconnectFailed] = useState(false);
  const disconnect = () => {
    disconnectCalendar().then(reload, (error: unknown) => {
      console.error("Disconnecting the calendar failed", error);
      setDisconnectFailed(true);
    });
  };

  return (
    <Card
      id="calendar-heading"
      domain="Calendar"
      title="Schedule this week"
      domainClass="text-protocol"
    >
      {linkFailed && (
        <p role="alert" className="text-sm text-bad">
          Connecting the calendar didn't work. Sign in with your own Google
          account and allow access.
        </p>
      )}
      {state.kind !== "ready" ? (
        <RemoteStatus state={state} what="calendar" onRetry={reload} />
      ) : state.data.status === "not-connected" ? (
        <>
          <p className="text-sm">
            Connect Google Calendar to get workout times that fit around your
            events.
          </p>
          <p className="text-sm text-muted">
            The app reads events in your own calendars and adds a workout only
            after you confirm it.
          </p>
          <ConnectLink label="Connect Google Calendar" />
        </>
      ) : state.data.status === "expired" ? (
        <>
          <p className="text-sm">
            Calendar access has expired. Connect it again to see suggestions.
          </p>
          <ConnectLink label="Connect again" />
        </>
      ) : state.data.status === "failed" ? (
        <RemoteStatus
          state={{ kind: "error" }}
          what="calendar"
          onRetry={reload}
        />
      ) : (
        <ConnectedWeek
          week={state.data}
          onDisconnect={disconnect}
          disconnectFailed={disconnectFailed}
        />
      )}
    </Card>
  );
}

function ConnectedWeek({
  week,
  onDisconnect,
  disconnectFailed,
}: {
  week: Extract<CalendarWeek, { status: "connected" }>;
  onDisconnect: () => void;
  disconnectFailed: boolean;
}) {
  return (
    <>
      <p className="text-sm text-muted">
        {week.events.length} event{week.events.length === 1 ? "" : "s"} left
        this week.{" "}
        {week.targetsFromPlan
          ? "Targets from your plan."
          : "No plan yet, so starter targets are used."}
      </p>
      {week.unreadableEvents > 0 && (
        <p className="text-sm text-warning">
          {week.unreadableEvents} events couldn't be read, so their times may
          not be avoided.
        </p>
      )}
      {week.suggestions.length === 0 ? (
        <p className="text-sm">
          Nothing to add: this week's targets are met or there is no free time
          left.
        </p>
      ) : (
        <ul aria-label="Suggested workouts">
          {week.suggestions.map((s) => (
            <SuggestionRow
              key={s.startUtc}
              suggestion={s}
              timeZone={week.timeZone}
            />
          ))}
        </ul>
      )}
      <button
        type="button"
        className="min-h-11 self-start text-sm text-muted underline hover:text-text"
        onClick={onDisconnect}
      >
        Disconnect calendar
      </button>
      {disconnectFailed && (
        <p role="alert" className="text-sm text-bad">
          Couldn't disconnect. Check your connection and try again.
        </p>
      )}
    </>
  );
}
