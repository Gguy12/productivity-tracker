import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "productivity-tracker",
    compatibilityDate: "2026-12-01",
    entrypoint: "src/server/index.ts",
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    env: {
      // Demo mode serves made-up data without login. Turned off in milestone 3, once login exists.
      DEMO_MODE: bindings.text("true"),
      OWNER_TIME_ZONE: bindings.text("UTC"),
    },
  },
});
