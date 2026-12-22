// A made-up LiftTrack for tests: OAuth metadata, client registration, tokens and an MCP server whose tools answer
// from a table. Nothing here talks to LiftTrack.
import { z } from "zod";
import { isDateKey, weekdayOf } from "../../core/dates";

const dateKey = z.string().refine(isDateKey, "must be a real YYYY-MM-DD date");

// What each LiftTrack tool accepts, copied from the input rules its MCP server publishes (checked 2026-12-22). A call
// that breaks them is refused here too, so a request the real LiftTrack would turn down fails a test first. Add a tool
// here before the app starts using it.
const TOOL_INPUTS: Record<string, z.ZodType> = {
  get_user_settings: z.strictObject({}),
  get_activities: z.strictObject({
    start_date: dateKey.optional(),
    end_date: dateKey.optional(),
    kinds: z.array(z.enum(["strength", "run", "ride"])).min(1).optional(),
    limit: z.number().max(100).optional(),
  }),
  get_activity_detail: z.strictObject({ activity_id: z.string().min(1) }),
  get_schedule: z.strictObject({ days_ahead: z.number().max(60).optional() }),
  get_workout_detail: z.strictObject({ workout_id: z.string().min(1) }),
  get_weekly_training_status: z.strictObject({
    week_start: dateKey.refine((day) => isDateKey(day) && weekdayOf(day) === "monday", "week_start must be a Monday").optional(),
    timezone: z.string().optional(),
  }),
};

/** Why LiftTrack would refuse this call, or null when it is fine. */
function refusal(tool: string, args: Record<string, unknown>): string | null {
  const input = TOOL_INPUTS[tool];
  if (input === undefined) return `${tool} has no input rules in the fake LiftTrack`;
  const checked = input.safeParse(args);
  return checked.success ? null : checked.error.issues.map((issue) => issue.message).join("; ");
}

type FakeOptions = {
  // A tool answers with a fixed value, or a function of the call's arguments.
  tools: Record<string, unknown>;
  // "expired" makes the token endpoint refuse, as LiftTrack does after the owner revokes access.
  tokens?: "ok" | "expired";
};

export type FakeLiftTrack = { fetch: typeof fetch; calls: { tool: string; args: Record<string, unknown> }[]; tokenRequests: URLSearchParams[] };

const ORIGIN = "https://mcp.lifttrackapp.com";
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
// LiftTrack streams answers as server-sent events.
const stream = (message: unknown) =>
  new Response(`event: message\ndata: ${JSON.stringify(message)}\n\n`, { headers: { "Content-Type": "text/event-stream", "Mcp-Session-Id": "s-1" } });

export function fakeLiftTrack({ tools, tokens = "ok" }: FakeOptions): FakeLiftTrack {
  const calls: FakeLiftTrack["calls"] = [];
  const tokenRequests: URLSearchParams[] = [];
  const answer = (input: RequestInfo | URL, init?: RequestInit): Response => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    const body = typeof init?.body === "string" ? init.body : "";
    switch (url.pathname) {
      case "/.well-known/oauth-protected-resource":
        return json({ resource: `${ORIGIN}/`, authorization_servers: [ORIGIN] });
      case "/.well-known/oauth-authorization-server":
        return json({ authorization_endpoint: `${ORIGIN}/authorize`, token_endpoint: `${ORIGIN}/token`, registration_endpoint: `${ORIGIN}/register` });
      case "/register":
        return json({ client_id: "fake-client" }, 201);
      case "/token": {
        tokenRequests.push(new URLSearchParams(body));
        if (tokens === "expired") return json({ error: "invalid_grant" }, 400);
        return json({ access_token: "fake-access", refresh_token: `fake-refresh-${tokenRequests.length}` });
      }
      case "/": {
        if (new Headers(init?.headers).get("Authorization") !== "Bearer fake-access") return json({ error: "unauthorized" }, 401);
        const message = JSON.parse(body) as { id?: number; method: string; params?: { name?: string; arguments?: Record<string, unknown> } };
        if (message.id === undefined) return new Response(null, { status: 202 });
        if (message.method === "initialize") return stream({ jsonrpc: "2.0", id: message.id, result: { protocolVersion: "2025-06-18", capabilities: {} } });
        const name = message.params?.name ?? "";
        const args = message.params?.arguments ?? {};
        calls.push({ tool: name, args });
        const refused = refusal(name, args);
        if (refused !== null) return stream({ jsonrpc: "2.0", id: message.id, result: { isError: true, content: [{ type: "text", text: refused }] } });
        const tool = tools[name];
        if (tool === undefined) return stream({ jsonrpc: "2.0", id: message.id, result: { isError: true, content: [{ type: "text", text: "unknown tool" }] } });
        const value: unknown = typeof tool === "function" ? (tool as (a: Record<string, unknown>) => unknown)(args) : tool;
        return stream({ jsonrpc: "2.0", id: message.id, result: { content: [{ type: "text", text: JSON.stringify(value) }] } });
      }
      default:
        return json({ error: "not found" }, 404);
    }
  };
  const fetcher: typeof fetch = (input, init) => Promise.resolve(answer(input, init));
  return { fetch: fetcher, calls, tokenRequests };
}
