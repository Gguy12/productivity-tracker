import type { Bindings } from "../app";
import { signInSettings } from "../auth/settings";
import { unseal } from "../auth/token-box";
import { loadCalendarLink } from "../db/calendar-link";
import { accessToken, type CalendarResult } from "./google-calendar";

/** An access token for the stored link, or why there is none. */
export async function linkedToken(env: Bindings, fetcher: typeof fetch): Promise<CalendarResult<string> | null> {
  const settings = signInSettings(env);
  const link = await loadCalendarLink(env.DB);
  if (!settings || !link) return null;
  const refreshToken = await unseal(settings.sessionSecret, link.refreshTokenSealed);
  if (refreshToken === null) return { ok: false, problem: "expired", detail: "stored token can't be opened" };
  return accessToken({ fetch: fetcher, clientId: settings.clientId, clientSecret: settings.clientSecret }, refreshToken);
}

