import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { isValidTimeZone, localDateKey } from "../core/dates";
import { workoutForDay } from "../core/plan";
import type { TodayView } from "../core/today";
import { toBase64Url } from "./auth/encoding";
import { createSessionToken, isValidSessionToken } from "./auth/session";
import { deleteOwnerData, exportOwnerData } from "./db/owner-data";
import type { SqlDatabase } from "./db/sql";
import { DEMO_PLAN, DEMO_RECOVERY, DEMO_SYNC_AGE_SEC } from "./demo/demo-data";
import { googleSignInUrl, signedInEmailFromCode } from "./google/google-sign-in";
import { isPublicRoute } from "./public-routes";

export type Bindings = {
  DEMO_MODE: string;
  OWNER_TIME_ZONE: string;
  DB: SqlDatabase;
  // Secrets. Missing until the owner sets them; sign-in explains what is missing.
  OWNER_EMAIL?: string | undefined;
  GOOGLE_CLIENT_ID?: string | undefined;
  GOOGLE_CLIENT_SECRET?: string | undefined;
  SESSION_SECRET?: string | undefined;
};

type AppOptions = {
  // Passed in so tests can fix the clock and stand in for Google.
  now: () => Date;
  fetch: typeof fetch;
};

type AppContext = Context<{ Bindings: Bindings }>;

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
    const timeZone = c.env.OWNER_TIME_ZONE;
    if (!isValidTimeZone(timeZone)) {
      return c.json({ error: "Server setting OWNER_TIME_ZONE is not a valid time zone" }, 500);
    }
    const instant = now();
    const date = localDateKey(instant, timeZone);
    const view: TodayView = {
      date,
      workout: workoutForDay(DEMO_PLAN, date),
      recovery: DEMO_RECOVERY,
      syncedAt: new Date(instant.getTime() - DEMO_SYNC_AGE_SEC * 1000).toISOString(),
    };
    return c.json(view);
  });

  app.get("/export", async (c) => {
    const instant = now();
    const day = isValidTimeZone(c.env.OWNER_TIME_ZONE) ? localDateKey(instant, c.env.OWNER_TIME_ZONE) : instant.toISOString().slice(0, 10);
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
