// The only API routes that work without login. Everything else is refused unless logged in (or in demo mode).
export const PUBLIC_ROUTES: ReadonlySet<string> = new Set(["GET /api/v1/health"]);

export function isPublicRoute(method: string, path: string): boolean {
  return PUBLIC_ROUTES.has(`${method} ${path}`);
}
