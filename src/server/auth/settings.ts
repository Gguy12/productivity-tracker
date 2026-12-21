import type { Bindings } from "../app";

const MIN_SESSION_SECRET_LENGTH = 32;

export type SignInSettings = {
  ownerEmail: string;
  clientId: string;
  clientSecret: string;
  sessionSecret: string;
};

/** The Google client and secrets, or null until all are set (and the session secret is long enough). */
export function signInSettings(env: Bindings): SignInSettings | null {
  const {
    OWNER_EMAIL,
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    SESSION_SECRET,
  } = env;
  if (
    !OWNER_EMAIL ||
    !GOOGLE_CLIENT_ID ||
    !GOOGLE_CLIENT_SECRET ||
    !SESSION_SECRET
  )
    return null;
  if (SESSION_SECRET.length < MIN_SESSION_SECRET_LENGTH) return null;
  return {
    ownerEmail: OWNER_EMAIL,
    clientId: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    sessionSecret: SESSION_SECRET,
  };
}
