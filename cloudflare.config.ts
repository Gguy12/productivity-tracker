import { bindings, defineConfig, triggers } from "cf/config";

// A fixed id for the local development database, so the `db:migrate:local` script in package.json (same id) and `npm run dev` share it.
const LOCAL_DATABASE_ID = "00000000-0000-4000-8000-000000000001";

export default defineConfig(({ mode }) => ({
  worker: {
    name: "productivity-tracker",
    compatibilityDate: "2026-12-01",
    entrypoint: "src/server/index.ts",
    // Every hour: send due reminders, and every third hour first pull new LiftTrack sessions (src/server/index.ts).
    triggers: [triggers.scheduled({ schedule: "0 * * * *" })],
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    env: {
      // `npm run dev` serves made-up data without login. Built and deployed apps always need sign-in.
      DEMO_MODE: bindings.text(mode === "development" ? "true" : "false"),
      OWNER_TIME_ZONE: bindings.text("UTC"),
      DB: bindings.d1(mode === "development" ? { id: LOCAL_DATABASE_ID } : { name: "productivity-tracker" }),
      OWNER_EMAIL: bindings.secret(),
      GOOGLE_CLIENT_ID: bindings.secret(),
      GOOGLE_CLIENT_SECRET: bindings.secret(),
      SESSION_SECRET: bindings.secret(),
      SYNC_TOKEN: bindings.secret(),
      VAPID_PUBLIC_KEY: bindings.secret(),
      VAPID_PRIVATE_KEY: bindings.secret(),
    },
  },
}));
