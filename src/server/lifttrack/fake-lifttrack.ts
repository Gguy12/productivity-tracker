// A made-up LiftTrack for tests: OAuth metadata, client registration, tokens and an MCP server whose tools answer
// from a table. Nothing here talks to LiftTrack.

type FakeOptions = {
  // A tool answers with a fixed value, or a function of the call's arguments. A function that throws refuses the call.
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
        const tool = tools[name];
        if (tool === undefined) return stream({ jsonrpc: "2.0", id: message.id, result: { isError: true, content: [{ type: "text", text: "unknown tool" }] } });
        try {
          const value: unknown = typeof tool === "function" ? (tool as (a: Record<string, unknown>) => unknown)(args) : tool;
          return stream({ jsonrpc: "2.0", id: message.id, result: { content: [{ type: "text", text: JSON.stringify(value) }] } });
        } catch (error) {
          const text = error instanceof Error ? error.message : String(error);
          return stream({ jsonrpc: "2.0", id: message.id, result: { isError: true, content: [{ type: "text", text }] } });
        }
      }
      default:
        return json({ error: "not found" }, 404);
    }
  };
  const fetcher: typeof fetch = (input, init) => Promise.resolve(answer(input, init));
  return { fetch: fetcher, calls, tokenRequests };
}
