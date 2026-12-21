import { vi } from "vitest";

/** A fake API for the week screens: answers GETs from `routes` and records PUTs. */
export function fakeWeekServer(routes: Record<string, unknown>) {
  const puts: { url: string; body: unknown }[] = [];
  const fetchMock = vi.fn<typeof fetch>((input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (init?.method === "PUT") {
      const body: unknown = JSON.parse(init.body as string);
      puts.push({ url, body });
      return Promise.resolve(new Response(JSON.stringify(body)));
    }
    if (!(url in routes))
      return Promise.resolve(new Response("{}", { status: 404 }));
    return Promise.resolve(new Response(JSON.stringify(routes[url])));
  });
  vi.stubGlobal("fetch", fetchMock);
  return { puts, fetchMock };
}
