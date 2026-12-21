import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { checkInPatchSchema, type CheckInView } from "../core/checkin";
import { addDays, isDateKey } from "../core/dates";
import { workoutForDay } from "../core/plan";
import { recoveryBaselineFor } from "../core/readiness";
import type { TodayView } from "../core/today";
import { toBase64Url } from "./auth/encoding";
import { createSessionToken, isValidSessionToken } from "./auth/session";
import { loadCheckIn, loadRecoveryHistory, saveCheckIn } from "./db/checkins";
import { deleteOwnerData, exportOwnerData } from "./db/owner-data";
import type { SqlDatabase } from "./db/sql";
import { DEMO_PLAN, DEMO_RECOVERY, DEMO_RECOVERY_BASELINE, DEMO_SYNC_AGE_SEC } from "./demo/demo-data";
import { googleSignInUrl, signedInEmailFromCode } from "./google/google-sign-in";
import { BAD_TIME_ZONE, ownerDay, type AppContext } from "./owner-day";
import { isPublicRoute } from "./public-routes";
import { heartRoutes } from "./routes/heart";
import { liftRoutes } from "./routes/lifts";
import { overviewRoutes } from "./routes/overview";
import { weekRoutes } from "./routes/weeks";

export type Bindings = {
  DEMO_MODE: string;
  OWNER_TIME_ZONE: string;
  DB: SqlDatabase;
  // Secrets. Missing until the owner sets them; sign-in explains what is missing.
  OWNER_EMAIL?: string | undefined;
  GOOGLE_CLIENT_ID?: string | undefined;
  GOOGLE_CLIENT_SECRET?: string | undefined;
  SESSION_SECRET?: string | undefined;
  // Shared with the Garmin sync job on the owner's PC.
  SYNC_TOKEN?: string | undefined;
};

type AppOptions = {
  // Passed in so tests can fix the clock and stand in for Google.
  now: () => Date;
  fetch: typeof fetch;
};


const SESSION_COOKIE = "session";
const STATE_COOKIE = "oauth_state";
const SESSION_LENGTH_SEC = 30 * 24 * 3600;
const SIGN_IN_WINDOW_SEC = 10 * 60;
const MIN_SESSION_SECRET_LENGTH = 32;
const DELETE_CONFIRMATION = "DELETE";

type SignInSettings = { ownerEmail: string; clientId: string; clientSecret: string; sessionSecret: string };

function signInSettings(env: Bindings): SignInSettings | null {
  const { OWNER_EMAIL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, SESSION_SECRET } = env;
  if (!OWNER_EMAIL || !GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !SESSION_SECRET) return null;
  if (SESSION_SECRET.length < MIN_SESSION_SECRET_LENGTH) return null;
  return { ownerEmail: OWNER_EMAIL, clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET, sessionSecret: SESSION_SECRET };
}

function notSetUp(c: AppContext) {
  return c.json(
    { error: "Sign-in is not set up: OWNER_EMAIL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and SESSION_SECRET are needed" },
    503,
  );
}

function callbackUrl(c: AppContext): string {
  return `${new URL(c.req.url).origin}/api/v1/auth/google/callback`;
}

const deleteRequestSchema = z.object({ confirm: z.literal(DELETE_CONFIRMATION) });

export function createApp({ now, fetch }: AppOptions) {
  const app = new Hono<{ Bindings: Bindings }>().basePath("/api/v1");
  const nowSec = () => Math.floor(now().getTime() / 1000);

  app.use(async (c, next) => {
    if (isPublicRoute(c.req.method, c.req.path) || c.env.DEMO_MODE === "true") {
      await next();
      return;
    }
    const settings = signInSettings(c.env);
    const token = getCookie(c, SESSION_COOKIE);
    if (settings && token && (await isValidSessionToken(settings.sessionSecret, token, nowSec()))) {
      await next();
      return;
    }
    return c.json({ error: "Login required" }, 401);
  });

  app.get("/health", (c) => c.json({ status: "ok" }));

  app.get("/auth/google", (c) => {
    const settings = signInSettings(c.env);
    if (!settings) return notSetUp(c);
    const state = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
    // Lax, not Strict: the browser must send it back when Google redirects here.
    setCookie(c, STATE_COOKIE, state, {
      httpOnly: true,
      secure: true,
      sameSite: "Lax",
      path: "/api/v1/auth",
      maxAge: SIGN_IN_WINDOW_SEC,
    });
    return c.redirect(googleSignInUrl({ clientId: settings.clientId, redirectUri: callbackUrl(c), state }), 302);
  });

  app.get("/auth/google/callback", async (c) => {
    const settings = signInSettings(c.env);
    if (!settings) return notSetUp(c);
    const expectedState = getCookie(c, STATE_COOKIE);
    deleteCookie(c, STATE_COOKIE, { path: "/api/v1/auth", secure: true });
    const code = c.req.query("code");
    if (!expectedState || c.req.query("state") !== expectedState || !code) {
      console.warn("Sign-in refused: missing or mismatched state");
      return c.redirect("/?signin=failed", 302);
    }

    const result = await signedInEmailFromCode({
      fetch,
      clientId: settings.clientId,
      clientSecret: settings.clientSecret,
      redirectUri: callbackUrl(c),
      code,
      nowSec: nowSec(),
    });
    if (!result.ok) {
      console.warn(`Sign-in failed: ${result.reason}`);
      return c.redirect("/?signin=failed", 302);
    }
    if (result.email.toLowerCase() !== settings.ownerEmail.toLowerCase()) {
      console.warn("Sign-in refused: not the owner's account");
      return c.redirect("/?signin=denied", 302);
    }

    const token = await createSessionToken(settings.sessionSecret, nowSec() + SESSION_LENGTH_SEC);
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true,
      secure: true,
      sameSite: "Strict",
      path: "/api",
      maxAge: SESSION_LENGTH_SEC,
    });
    return c.redirect("/", 302);
  });

  app.post("/auth/sign-out", (c) => {
    deleteCookie(c, SESSION_COOKIE, { path: "/api", secure: true });
    return c.body(null, 204);
  });

  app.get("/me", (c) => c.json({ demo: c.env.DEMO_MODE === "true" }));

  app.get("/today", (c) => {
    const instant = now();
    const date = ownerDay(c, instant);
    if (date === null) return c.json(BAD_TIME_ZONE, 500);
    const view: TodayView = {
      date,
      workout: workoutForDay(DEMO_PLAN, date),
      recovery: DEMO_RECOVERY,
      syncedAt: new Date(instant.getTime() - DEMO_SYNC_AGE_SEC * 1000).toISOString(),
    };
    return c.json(view);
  });

  app.get("/checkin/today", async (c) => {
    const date = ownerDay(c, now());
    if (date === null) return c.json(BAD_TIME_ZONE, 500);
    const recovery =
      c.env.DEMO_MODE === "true"
        ? DEMO_RECOVERY_BASELINE
        : recoveryBaselineFor(await loadRecoveryHistory(c.env.DB, addDays(date, -29), date), date);
    const view: CheckInView = { date, checkIn: await loadCheckIn(c.env.DB, date), recovery };
    return c.json(view);
  });

  app.put("/checkin/:date", async (c) => {
    const today = ownerDay(c, now());
    if (today === null) return c.json(BAD_TIME_ZONE, 500);
    const date = c.req.param("date");
    if (!isDateKey(date) || date > today) {
      return c.json({ error: "The date must be a real day, today or earlier, as YYYY-MM-DD" }, 400);
    }
    const patch = checkInPatchSchema.safeParse(await c.req.json().catch(() => null));
    if (!patch.success) return c.json({ error: "Invalid check-in", issues: patch.error.issues }, 400);
    return c.json(await saveCheckIn(c.env.DB, date, patch.data, now()));
  });

  app.route("/weeks", weekRoutes(now));
  app.route("/lifts", liftRoutes(now));
  app.route("/", heartRoutes(now));
  app.route("/overview", overviewRoutes(now));

  app.get("/export", async (c) => {
    const instant = now();
    const day = ownerDay(c, instant);
    if (day === null) return c.json(BAD_TIME_ZONE, 500);
    c.header("Content-Disposition", `attachment; filename="productivity-tracker-export-${day}.json"`);
    return c.json(await exportOwnerData(c.env.DB, instant));
  });

  app.delete("/data", async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    if (!deleteRequestSchema.safeParse(body).success) {
      return c.json({ error: `Send {"confirm": "${DELETE_CONFIRMATION}"} to delete all data` }, 400);
    }
    await deleteOwnerData(c.env.DB);
    return c.body(null, 204);
  });

  return app;
}
