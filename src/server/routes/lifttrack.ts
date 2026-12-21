import { Hono } from "hono";
import { refreshDue, type RefreshResult } from "../../core/schedule";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { Bindings } from "../app";
import { toBase64Url } from "../auth/encoding";
import { signInSettings } from "../auth/settings";
import { seal } from "../auth/token-box";
import { lastSyncedAt } from "../db/heart";
import { deleteLiftTrackLink, loadLiftTrackLink, saveLiftTrackLink } from "../db/lifttrack";
import { authorizeUrl, discover, exchangeCode, LiftTrackError, pkcePair, registerClient } from "../lifttrack/lifttrack-client";
import { logCalendarSync, syncWorkoutsToCalendar } from "../calendar-sync";
import { syncLiftTrack } from "../lifttrack/lifttrack-sync";
import type { AppContext } from "../owner-day";
import { GARMIN, LIFTTRACK } from "./heart";

const FLOW_COOKIE = "lifttrack_flow";
const FLOW_PATH = "/api/v1/auth/lifttrack";
const CONNECT_WINDOW_SEC = 10 * 60;

function callbackUrl(c: AppContext): string {
  return `${new URL(c.req.url).origin}/api/v1/auth/lifttrack/callback`;
}

// The flow cookie carries what the callback needs: the state that proves the owner started it, the PKCE verifier,
// and the client id LiftTrack just registered. It is httpOnly, short-lived and limited to the auth path.
type Flow = { state: string; verifier: string; clientId: string };

function readFlow(raw: string | undefined): Flow | null {
  if (!raw) return null;
  const [state, verifier, clientId] = raw.split("~");
  return state && verifier && clientId ? { state, verifier, clientId } : null;
}

export function liftTrackRoutes({ now, fetch: fetcher }: { now: () => Date; fetch: typeof fetch }) {
  const routes = new Hono<{ Bindings: Bindings }>();

  // Needs login: only the signed-in owner can start linking LiftTrack.
  routes.get("/auth/lifttrack", async (c) => {
    if (!signInSettings(c.env)) return c.json({ error: "Sign-in is not set up" }, 503);
    try {
      const endpoints = await discover(fetcher);
      const clientId = await registerClient(fetcher, endpoints, callbackUrl(c));
      const { verifier, challenge } = await pkcePair();
      const state = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
      // Lax: the browser must send it back when LiftTrack redirects to the callback.
      setCookie(c, FLOW_COOKIE, [state, verifier, clientId].join("~"), {
        httpOnly: true,
        secure: true,
        sameSite: "Lax",
        path: FLOW_PATH,
        maxAge: CONNECT_WINDOW_SEC,
      });
      return c.redirect(authorizeUrl(endpoints, { clientId, redirectUri: callbackUrl(c), state, challenge }), 302);
    } catch (error) {
      console.warn("LiftTrack connect failed", error instanceof Error ? error.message : error);
      return c.redirect("/?lifttrack=failed#account", 302);
    }
  });

  // Public (LiftTrack redirects here without the Strict session cookie); the flow cookie proves the owner started it.
  routes.get("/auth/lifttrack/callback", async (c) => {
    const settings = signInSettings(c.env);
    if (!settings) return c.json({ error: "Sign-in is not set up" }, 503);
    const flow = readFlow(getCookie(c, FLOW_COOKIE));
    deleteCookie(c, FLOW_COOKIE, { path: FLOW_PATH, secure: true });
    const code = c.req.query("code");
    if (!flow || c.req.query("state") !== flow.state || !code) {
      console.warn("LiftTrack link refused: missing or mismatched state");
      return c.redirect("/?lifttrack=failed#account", 302);
    }
    try {
      const tokens = await exchangeCode(fetcher, await discover(fetcher), {
        clientId: flow.clientId,
        redirectUri: callbackUrl(c),
        code,
        verifier: flow.verifier,
      });
      if (tokens.refreshToken === null) throw new LiftTrackError("failed", "LiftTrack gave no refresh token");
      await saveLiftTrackLink(c.env.DB, flow.clientId, await seal(settings.sessionSecret, tokens.refreshToken), now());
    } catch (error) {
      console.warn("LiftTrack link failed", error instanceof Error ? error.message : error);
      return c.redirect("/?lifttrack=failed#account", 302);
    }
    // Pull history right away so the trends have data the first time the owner looks.
    const result = await syncLiftTrack(c.env, fetcher, now());
    if (result.status !== "synced") console.warn(`First LiftTrack sync: ${result.status}`);
    return c.redirect("/#account", 302);
  });

  routes.get("/lifttrack/status", async (c) => {
    const [link, syncedAtUtc] = await Promise.all([loadLiftTrackLink(c.env.DB), lastSyncedAt(c.env.DB, LIFTTRACK)]);
    return c.json({ connected: link !== null, linkedAtUtc: link?.linkedAtUtc ?? null, syncedAtUtc });
  });

  routes.post("/lifttrack/sync", async (c) => {
    const result = await syncLiftTrack(c.env, fetcher, now());
    if (result.status === "failed" || result.status === "expired") console.warn(`LiftTrack sync ${result.status}: ${result.detail}`);
    // Always 200: the result says what happened, and a 401 here would read as "signed out" to the app.
    // The detail can name a field LiftTrack changed; it never holds a token.
    return c.json(result);
  });

  // The app calls this when it opens, so a sign-in or a visit starts with fresh data.
  routes.post("/sync/refresh", async (c) => {
    const at = now();
    const lastLiftTrack = await lastSyncedAt(c.env.DB, LIFTTRACK);
    let liftTrack: RefreshResult["liftTrack"] = "fresh";
    if (refreshDue(lastLiftTrack, at)) {
      const result = await syncLiftTrack(c.env, fetcher, at);
      if (result.status === "failed" || result.status === "expired") console.warn(`LiftTrack refresh ${result.status}: ${result.detail}`);
      liftTrack = result.status;
      if (result.status === "synced") logCalendarSync(await syncWorkoutsToCalendar(c.env, fetcher, at));
    }
    const [liftTrackSyncedAtUtc, garminSyncedAtUtc] = await Promise.all([lastSyncedAt(c.env.DB, LIFTTRACK), lastSyncedAt(c.env.DB, GARMIN)]);
    const body: RefreshResult = { liftTrack, liftTrackSyncedAtUtc, garminSyncedAtUtc };
    return c.json(body);
  });

  routes.delete("/lifttrack/link", async (c) => {
    await deleteLiftTrackLink(c.env.DB);
    return c.body(null, 204);
  });

  return routes;
}
