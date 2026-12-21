import { createApp, type Bindings } from "../app";
import { createSessionToken } from "../auth/session";
import { fakeTokenEndpoint } from "../google/fake-google";
import { createTestDatabase } from "./test-database";

export const SESSION_SECRET = "test-session-secret-at-least-32-chars";

/** An app with a fixed clock, a fresh database and a signed-in owner, for API tests. */
export function testApp(
  now: Date,
  overrides: Partial<Bindings> = {},
  fetcher: typeof fetch = fakeTokenEndpoint({}),
) {
  const app = createApp({ now: () => now, fetch: fetcher });
  const env: Bindings = {
    DEMO_MODE: "false",
    OWNER_TIME_ZONE: "UTC",
    DB: createTestDatabase(),
    OWNER_EMAIL: "owner@example.com",
    GOOGLE_CLIENT_ID: "id",
    GOOGLE_CLIENT_SECRET: "secret",
    SESSION_SECRET,
    ...overrides,
  };
  const signedIn = async (
    init: RequestInit = {},
    contentType = "application/json",
  ): Promise<RequestInit> => {
    const token = await createSessionToken(
      SESSION_SECRET,
      now.getTime() / 1000 + 3600,
    );
    return {
      ...init,
      headers: { Cookie: `session=${token}`, "Content-Type": contentType },
    };
  };
  return {
    env,
    get: async (path: string) => app.request(path, await signedIn(), env),
    put: async (path: string, body: unknown) =>
      app.request(
        path,
        await signedIn({ method: "PUT", body: JSON.stringify(body) }),
        env,
      ),
    post: async (path: string, body: string, contentType: string) =>
      app.request(
        path,
        await signedIn({ method: "POST", body }, contentType),
        env,
      ),
    delete: async (path: string, body?: unknown) =>
      app.request(
        path,
        await signedIn({
          method: "DELETE",
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        }),
        env,
      ),
    anonymous: (path: string, init: RequestInit = {}) =>
      app.request(path, init, env),
  };
}
