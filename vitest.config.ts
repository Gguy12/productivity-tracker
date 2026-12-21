import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Kept apart from vite.config.ts so tests don't start the Cloudflare runtime.
export default defineConfig({
  plugins: [react()],
  test: {
    include: ["src/**/*.test.{ts,tsx}", "garmin-sync/**/*.test.ts"],
    setupFiles: ["src/test-setup.ts"],
  },
});
