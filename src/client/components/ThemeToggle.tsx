import { Moon, Sun } from "lucide-react";
import { useTheme } from "../theme-mode";

/** Switches between the dark default and light mode on this device. */
export function ThemeToggle({ showLabel = true }: { showLabel?: boolean }) {
  const [mode, setMode] = useTheme();
  const light = mode === "light";
  const Icon = light ? Sun : Moon;
  return (
    <button
      type="button"
      aria-pressed={light}
      aria-label={showLabel ? undefined : "Light mode"}
      title={showLabel ? undefined : "Light mode"}
      onClick={() => {
        setMode(light ? "dark" : "light");
      }}
      className="flex min-h-11 min-w-11 items-center gap-3 rounded-md px-3 text-sm text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-text"
    >
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      {showLabel && "Light mode"}
    </button>
  );
}
