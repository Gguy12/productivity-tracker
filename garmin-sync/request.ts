// Requests that outlast a short outage: Garmin's servers sometimes time out for a few minutes.

const TOKEN_URL = "https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token";
// About 8 minutes of waiting in all, so a run ends well before the next hourly one starts.
const RETRY_WAITS_MS = [30_000, 120_000, 300_000];
const TRY_TIMEOUT_MS = 60_000;

export type RequestDeps = { fetcher: typeof fetch; wait: (ms: number) => Promise<void> };
const realDeps: RequestDeps = { fetcher: fetch, wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) };

/** A service answered with an error status. */
class AnswerError extends Error {
  readonly status: number;
  constructor(service: string, status: number, body: string) {
    super(`${service} answered ${String(status)}: ${body.slice(0, 200)}`);
    this.status = status;
  }
}

async function tryOnce(service: string, url: string, init: RequestInit, fetcher: typeof fetch): Promise<Response> {
  let response: Response;
  try {
    response = await fetcher(url, { ...init, signal: AbortSignal.timeout(TRY_TIMEOUT_MS) });
  } catch (error) {
    throw new Error(`${service} could not be reached: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
  if (!response.ok) throw new AnswerError(service, response.status, await response.text());
  return response;
}

// An outage or "too many requests" passes with time; any other refusal would only be repeated.
const mayPass = (error: unknown) => !(error instanceof AnswerError) || error.status >= 500 || error.status === 429;

/** A successful answer from a service, trying again after each wait while the service is down. */
export async function request(service: string, url: string, init: RequestInit = {}, deps = realDeps, waitsMs = RETRY_WAITS_MS): Promise<Response> {
  for (const waitMs of waitsMs) {
    try {
      return await tryOnce(service, url, init, deps.fetcher);
    } catch (error) {
      if (!mayPass(error)) throw error;
      console.warn(`${error instanceof Error ? error.message : String(error)}. Trying again in ${String(waitMs / 1000)} s`);
      await deps.wait(waitMs);
    }
  }
  return tryOnce(service, url, init, deps.fetcher);
}

/** Garmin answers with the bare token as plain text. It is never printed: it gives read access to the owner's data. */
export async function garminToken(apiKey: string, deps = realDeps): Promise<string> {
  let response: Response;
  try {
    response = await request("Garmin's token service", TOKEN_URL, { method: "POST", headers: { Authorization: `ApiKey ${apiKey}` } }, deps);
  } catch (error) {
    if (error instanceof AnswerError && (error.status === 401 || error.status === 403)) throw new Error(`Garmin refused the API key (${String(error.status)})`, { cause: error });
    throw error;
  }
  const token = (await response.text()).trim();
  if (token === "") throw new Error("Garmin's token answer was empty");
  return token;
}
