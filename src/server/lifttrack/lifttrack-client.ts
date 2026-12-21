import { z } from "zod";
import { toBase64Url } from "../auth/encoding";

// LiftTrack has no REST API; its data is reached through its MCP server, which signs apps in with OAuth: the app
// registers itself (dynamic client registration), the owner approves once (code flow with PKCE), and a refresh token
// keeps the link alive. MCP calls are JSON-RPC over HTTP; answers come as JSON or as a server-sent event stream.

export const LIFTTRACK_MCP_URL = "https://mcp.lifttrackapp.com/";
const PROTOCOL_VERSION = "2025-06-18";

export class LiftTrackError extends Error {
  constructor(
    readonly problem: "expired" | "failed",
    detail: string,
  ) {
    super(detail);
  }
}

export type Endpoints = { authorize: string; token: string; register: string };
export type Tokens = { accessToken: string; refreshToken: string | null };

const resourceSchema = z.object({ authorization_servers: z.array(z.url()).min(1) });
const serverSchema = z.object({ authorization_endpoint: z.url(), token_endpoint: z.url(), registration_endpoint: z.url() });
const clientSchema = z.object({ client_id: z.string().min(1) });
const tokenSchema = z.object({ access_token: z.string().min(1), refresh_token: z.string().min(1).optional() });

async function getJson(fetcher: typeof fetch, url: string, init?: RequestInit): Promise<unknown> {
  const response = await fetcher(url, init);
  if (!response.ok) throw new LiftTrackError(response.status === 401 ? "expired" : "failed", `${url} answered ${response.status}`);
  return response.json();
}

/** Where LiftTrack signs apps in, from its published OAuth metadata. */
export async function discover(fetcher: typeof fetch): Promise<Endpoints> {
  const origin = new URL(LIFTTRACK_MCP_URL).origin;
  const resource = resourceSchema.parse(await getJson(fetcher, `${origin}/.well-known/oauth-protected-resource`));
  const issuer = (resource.authorization_servers[0] ?? origin).replace(/\/$/, "");
  const server = serverSchema.parse(await getJson(fetcher, `${issuer}/.well-known/oauth-authorization-server`));
  return { authorize: server.authorization_endpoint, token: server.token_endpoint, register: server.registration_endpoint };
}

export async function registerClient(fetcher: typeof fetch, endpoints: Endpoints, redirectUri: string): Promise<string> {
  const body = await getJson(fetcher, endpoints.register, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "Productivity Tracker",
      redirect_uris: [redirectUri],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      // A public client: the code verifier proves the request, so there is no client secret to keep.
      token_endpoint_auth_method: "none",
    }),
  });
  return clientSchema.parse(body).client_id;
}

export async function pkcePair(): Promise<{ verifier: string; challenge: string }> {
  const verifier = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return { verifier, challenge: toBase64Url(new Uint8Array(digest)) };
}

export function authorizeUrl(endpoints: Endpoints, args: { clientId: string; redirectUri: string; state: string; challenge: string }): string {
  const url = new URL(endpoints.authorize);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: args.clientId,
    redirect_uri: args.redirectUri,
    state: args.state,
    code_challenge: args.challenge,
    code_challenge_method: "S256",
    resource: LIFTTRACK_MCP_URL,
  }).toString();
  return url.toString();
}

async function tokenRequest(fetcher: typeof fetch, endpoints: Endpoints, form: Record<string, string>): Promise<Tokens> {
  const response = await fetcher(endpoints.token, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...form, resource: LIFTTRACK_MCP_URL }).toString(),
  });
  // OAuth answers 400 invalid_grant when the owner revoked the link or the refresh token ran out.
  if (response.status === 400 || response.status === 401) throw new LiftTrackError("expired", `token endpoint answered ${response.status}`);
  if (!response.ok) throw new LiftTrackError("failed", `token endpoint answered ${response.status}`);
  const body = tokenSchema.parse(await response.json());
  return { accessToken: body.access_token, refreshToken: body.refresh_token ?? null };
}

export function exchangeCode(fetcher: typeof fetch, endpoints: Endpoints, args: { clientId: string; redirectUri: string; code: string; verifier: string }) {
  return tokenRequest(fetcher, endpoints, {
    grant_type: "authorization_code",
    client_id: args.clientId,
    redirect_uri: args.redirectUri,
    code: args.code,
    code_verifier: args.verifier,
  });
}

export function refreshTokens(fetcher: typeof fetch, endpoints: Endpoints, clientId: string, refreshToken: string) {
  return tokenRequest(fetcher, endpoints, { grant_type: "refresh_token", client_id: clientId, refresh_token: refreshToken });
}

const rpcResultSchema = z.object({
  id: z.number(),
  result: z
    .object({
      isError: z.boolean().optional(),
      structuredContent: z.unknown().optional(),
      content: z.array(z.object({ type: z.string(), text: z.string().optional() })).default([]),
    })
    .optional(),
  error: z.object({ message: z.string() }).optional(),
});

// A streamed answer is a list of "data:" lines; the one carrying our request id is the answer.
function rpcMessages(contentType: string, text: string): unknown[] {
  if (!contentType.includes("text/event-stream")) return [JSON.parse(text)];
  return text
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => JSON.parse(line.slice("data:".length)) as unknown);
}

export type McpSession = { call: (tool: string, args?: Record<string, unknown>) => Promise<unknown> };

/** Opens an MCP session with LiftTrack and returns a way to call its tools. */
export async function openMcp(fetcher: typeof fetch, accessToken: string): Promise<McpSession> {
  let sessionId: string | null = null;
  let nextId = 1;
  const post = async (message: object) => {
    const response = await fetcher(LIFTTRACK_MCP_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": PROTOCOL_VERSION,
        ...(sessionId === null ? {} : { "Mcp-Session-Id": sessionId }),
      },
      body: JSON.stringify(message),
    });
    if (!response.ok) throw new LiftTrackError(response.status === 401 ? "expired" : "failed", `MCP server answered ${response.status}`);
    sessionId = response.headers.get("Mcp-Session-Id") ?? sessionId;
    return response;
  };
  const request = async (method: string, params: object) => {
    const id = nextId++;
    const response = await post({ jsonrpc: "2.0", id, method, params });
    const messages = rpcMessages(response.headers.get("Content-Type") ?? "", await response.text());
    const answer = messages.map((m) => rpcResultSchema.safeParse(m)).find((r) => r.success && r.data.id === id);
    if (!answer?.success) throw new LiftTrackError("failed", `no answer to ${method}`);
    if (answer.data.error) throw new LiftTrackError("failed", `${method} failed: ${answer.data.error.message}`);
    return answer.data.result;
  };

  await request("initialize", { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo: { name: "productivity-tracker", version: "1" } });
  await post({ jsonrpc: "2.0", method: "notifications/initialized" });

  return {
    call: async (tool, args = {}) => {
      const result = await request("tools/call", { name: tool, arguments: args });
      const text = result?.content.find((part) => part.type === "text")?.text;
      if (result?.isError) throw new LiftTrackError("failed", `${tool} failed: ${text ?? "no detail"}`);
      if (result?.structuredContent !== undefined) return result.structuredContent;
      if (text === undefined) throw new LiftTrackError("failed", `${tool} gave no content`);
      return JSON.parse(text) as unknown;
    },
  };
}
