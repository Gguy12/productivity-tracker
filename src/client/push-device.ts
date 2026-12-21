// The browser side of reminders: whether this device can get them, and turning them on or off here.

export type PushSupport = "supported" | "needs-home-screen" | "unsupported";

/** What the Reminders card needs from the browser; tests pass a fake. */
export type PushDevice = {
  support: () => PushSupport;
  permission: () => NotificationPermission;
  /** The push endpoint this device is subscribed with, or null. */
  current: () => Promise<string | null>;
  subscribe: (publicKey: string) => Promise<string>;
  unsubscribe: () => Promise<string | null>;
};

function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(base64Url.length / 4) * 4, "=");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

const registration = () => navigator.serviceWorker.ready;

export const browserPushDevice: PushDevice = {
  support: () => {
    if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) return "supported";
    // iPhone and iPad allow web push only in an app added to the Home Screen.
    return /iPhone|iPad/.test(navigator.userAgent) ? "needs-home-screen" : "unsupported";
  },
  permission: () => Notification.permission,
  current: async () => (await (await registration()).pushManager.getSubscription())?.endpoint ?? null,
  subscribe: async (publicKey) => {
    if ((await Notification.requestPermission()) !== "granted") throw new Error("Notifications were not allowed");
    // userVisibleOnly: every push shows a notification, which browsers require.
    const subscription = await (await registration()).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
    return subscription.endpoint;
  },
  unsubscribe: async () => {
    const subscription = await (await registration()).pushManager.getSubscription();
    if (subscription === null) return null;
    await subscription.unsubscribe();
    return subscription.endpoint;
  },
};
