// The only API routes that work without login. Everything else is refused unless logged in (or in demo mode).
export const PUBLIC_ROUTES: ReadonlySet<string> = new Set([
  "GET /api/v1/health",
  "GET /api/v1/auth/google",
  "GET /api/v1/auth/google/callback",
  "POST /api/v1/auth/sign-out",
  // Not open: the sync job has no cookie, so this route checks SYNC_TOKEN itself.
  "POST /api/v1/sync/garmin",
]);

export function isPublicRoute(method: string, path: string): boolean {
  return PUBLIC_ROUTES.has(`${method} ${path}`);
}
