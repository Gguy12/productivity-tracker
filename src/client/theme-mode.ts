import { useCallback, useSyncExternalStore } from "react";

// Dark is the default look; light is the owner's opt-in, kept on this device.
export type ThemeMode = "dark" | "light";
const KEY = "theme";
const BACKGROUNDS: Record<ThemeMode, string> = {
  dark: "#0b0d10",
  light: "#f6f8fa",
};

export function savedTheme(): ThemeMode {
  return localStorage.getItem(KEY) === "light" ? "light" : "dark";
}

export function applyTheme(mode: ThemeMode): void {
  document.documentElement.dataset.theme = mode;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", BACKGROUNDS[mode]);
}

export function saveTheme(mode: ThemeMode): void {
  localStorage.setItem(KEY, mode);
  applyTheme(mode);
}

const CHANGE = "themechange";

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE, onChange);
  return () => {
    window.removeEventListener(CHANGE, onChange);
  };
}

/** The current theme, shared by every toggle on the page. */
export function useTheme(): [ThemeMode, (mode: ThemeMode) => void] {
  const mode = useSyncExternalStore(subscribe, savedTheme);
  const set = useCallback((next: ThemeMode) => {
    saveTheme(next);
    window.dispatchEvent(new Event(CHANGE));
  }, []);
  return [mode, set];
}
