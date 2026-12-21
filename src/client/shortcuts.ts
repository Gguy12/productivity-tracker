import { CHECKIN_HASH, TABS } from "./tabs";

type KeyPress = Pick<
  KeyboardEvent,
  "key" | "altKey" | "ctrlKey" | "metaKey" | "target"
>;

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
}

/** The address a key press jumps to: 1 to 5 pick a tab, C opens the check-in. */
export function shortcutHash(press: KeyPress): string | null {
  if (press.altKey || press.ctrlKey || press.metaKey) return null;
  if (isTyping(press.target)) return null;
  if (press.key.toLowerCase() === "c") return CHECKIN_HASH;
  const tab = TABS[Number(press.key) - 1];
  return /^[1-9]$/.test(press.key) && tab ? `#${tab.id}` : null;
}
