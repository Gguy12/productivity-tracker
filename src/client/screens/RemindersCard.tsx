import { useEffect, useState } from "react";
import { REMINDER_KINDS, REMINDER_TIMES, type ReminderKind, type ReminderSettings } from "../../core/reminders";
import { addReminderDevice, fetchReminders, removeReminderDevice, saveReminderSettings } from "../api";
import { RemoteStatus, useRemote } from "../components/useRemote";
import type { PushDevice } from "../push-device";
import { CARD, SECONDARY_BUTTON } from "../styles";

const LABELS: Record<ReminderKind, string> = {
  "weigh-in": "Weigh in, every day",
  "missed-workout": "A missed workout, the next morning",
  "week-end": "Wrap-Up, Friday afternoon",
  "week-start": "Kickoff, Saturday evening",
};

const at = (kind: ReminderKind) => `${String(REMINDER_TIMES[kind].hour).padStart(2, "0")}:00`;

type DeviceState = "checking" | "off" | "on" | "working" | "failed";

/** Turns reminders on for this device and picks which ones come. */
export function RemindersCard({ device }: { device: PushDevice }) {
  const { state, reload } = useRemote(fetchReminders, "reminders");
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [deviceState, setDeviceState] = useState<DeviceState>("checking");
  const supported = device.support() === "supported";

  useEffect(() => {
    if (!supported) return;
    device.current().then(
      (endpoint) => {
        setDeviceState(endpoint === null ? "off" : "on");
      },
      (error: unknown) => {
        console.error("Checking this device's reminders failed", error);
        setDeviceState("failed");
      },
    );
  }, [device, supported]);

  const run = (action: () => Promise<unknown>, after: DeviceState) => {
    setDeviceState("working");
    action().then(
      () => {
        setDeviceState(after);
      },
      (error: unknown) => {
        console.error("Changing this device's reminders failed", error);
        setDeviceState("failed");
      },
    );
  };

  const turnOn = (publicKey: string) => {
    run(async () => addReminderDevice(await device.subscribe(publicKey)), "on");
  };
  const turnOff = () => {
    run(async () => {
      const endpoint = await device.unsubscribe();
      if (endpoint !== null) await removeReminderDevice(endpoint);
    }, "off");
  };

  const toggle = (current: ReminderSettings, kind: ReminderKind, on: boolean) => {
    const next = { ...current, [kind]: on };
    setSettings(next);
    saveReminderSettings(next).catch((error: unknown) => {
      console.error("Saving reminder settings failed", error);
      setSettings(current);
    });
  };

  return (
    <section aria-labelledby="reminders-heading" className={CARD}>
      <h2 id="reminders-heading" className="text-sm font-bold tracking-wide uppercase">
        <span className="text-protocol">Habits</span> · Reminders
      </h2>
      {state.kind !== "ready" ? (
        <RemoteStatus state={state} what="reminders" onRetry={reload} />
      ) : state.data.publicKey === null ? (
        <p className="text-sm text-muted">Reminders aren't set up on the server yet.</p>
      ) : (
        <>
          <DeviceLine device={device} deviceState={deviceState} onTurnOn={() => { turnOn(state.data.publicKey ?? ""); }} onTurnOff={turnOff} />
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm">Send me</legend>
            {REMINDER_KINDS.map((kind) => {
              const current = settings ?? state.data.settings;
              return (
                <label key={kind} className="flex min-h-11 items-center gap-3 text-sm">
                  <input type="checkbox" className="size-5 accent-protocol" checked={current[kind]} onChange={(event) => { toggle(current, kind, event.target.checked); }} />
                  <span>
                    {LABELS[kind]} <span className="font-mono text-muted tabular-nums">{at(kind)}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>
        </>
      )}
    </section>
  );
}

function DeviceLine({ device, deviceState, onTurnOn, onTurnOff }: { device: PushDevice; deviceState: DeviceState; onTurnOn: () => void; onTurnOff: () => void }) {
  const support = device.support();
  if (support === "needs-home-screen") {
    return <p className="text-sm text-muted">On iPhone, add the app to your Home Screen first (Share, then Add to Home Screen), open it from there, and turn reminders on.</p>;
  }
  if (support === "unsupported") return <p className="text-sm text-muted">This browser can't show reminders. Try Chrome, Edge, Firefox or Safari.</p>;
  if (device.permission() === "denied") return <p className="text-sm text-muted">Notifications are blocked for this site. Allow them in the browser's site settings, then come back.</p>;
  if (deviceState === "checking") return <p className="text-sm text-muted">Checking this device…</p>;
  return (
    <>
      <p role="status" className="text-sm">
        {deviceState === "on" ? "On for this device." : deviceState === "failed" ? "That didn't work. Try again." : "Off for this device."}
      </p>
      {deviceState === "on" ? (
        <button type="button" className={`self-start ${SECONDARY_BUTTON}`} onClick={onTurnOff}>
          Turn off on this device
        </button>
      ) : (
        <button type="button" className={`self-start ${SECONDARY_BUTTON}`} disabled={deviceState === "working"} onClick={onTurnOn}>
          {deviceState === "working" ? "Turning on…" : "Turn on reminders on this device"}
        </button>
      )}
    </>
  );
}
