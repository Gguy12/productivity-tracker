// The only API routes that work without login. Everything else is refused unless logged in (or in demo mode).
export const PUBLIC_ROUTES: ReadonlySet<string> = new Set([
  "GET /api/v1/health",
  "GET /api/v1/auth/google",
  "GET /api/v1/auth/google/callback",
  "POST /api/v1/auth/sign-out",
  // Google redirects here without the session cookie; the handler checks its own state cookie.
  "GET /api/v1/auth/google/calendar/callback",
  // LiftTrack redirects here without the session cookie; the handler checks its own flow cookie.
  "GET /api/v1/auth/lifttrack/callback",
  // Not open: the sync job has no cookie, so this route checks SYNC_TOKEN itself.
  "POST /api/v1/sync/garmin",
  // Same: the Garmin job asks whether it is due, with SYNC_TOKEN.
  "GET /api/v1/sync/garmin/due",
  // Same: run from the terminal after a deploy, with SYNC_TOKEN.
  "POST /api/v1/sync/check",
]);

export function isPublicRoute(method: string, path: string): boolean {
  return PUBLIC_ROUTES.has(`${method} ${path}`);
}
