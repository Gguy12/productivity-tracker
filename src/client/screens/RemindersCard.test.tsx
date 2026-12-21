// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PushDevice } from "../push-device";
import { RemindersCard } from "./RemindersCard";

const ALL_ON = { "weigh-in": true, "missed-workout": true, "week-start": true, "week-end": true };
const ENDPOINT = "https://push.example.com/device-1";

function serve(publicKey: string | null = "public-key", status = 200) {
  const fetchMock = vi.fn<typeof fetch>((input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url === "/api/v1/reminders" && (init?.method ?? "GET") === "GET") {
      return Promise.resolve(new Response(JSON.stringify({ publicKey, settings: ALL_ON }), { status }));
    }
    return Promise.resolve(new Response(null, { status: 204 }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function fakeDevice(overrides: Partial<PushDevice> = {}): PushDevice {
  return {
    support: () => "supported",
    permission: () => "default",
    current: () => Promise.resolve(null),
    subscribe: () => Promise.resolve(ENDPOINT),
    unsubscribe: () => Promise.resolve(ENDPOINT),
    ...overrides,
  };
}

const calls = (fetchMock: ReturnType<typeof serve>, method: string) =>
  fetchMock.mock.calls.filter(([, init]) => init?.method === method).map(([url, init]) => [url, JSON.parse(typeof init?.body === "string" ? init.body : "null") as unknown]);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("RemindersCard", () => {
  it("says it is loading", () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockReturnValue(new Promise(() => {})));
    render(<RemindersCard device={fakeDevice()} />);
    expect(screen.getByText("Loading reminders…")).toBeInTheDocument();
  });

  it("offers a retry when the settings fail to load", async () => {
    serve("public-key", 500);
    render(<RemindersCard device={fakeDevice()} />);
    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("says reminders aren't set up while the server has no keys", async () => {
    serve(null);
    render(<RemindersCard device={fakeDevice()} />);
    expect(await screen.findByText("Reminders aren't set up on the server yet.")).toBeInTheDocument();
  });

  it("turns reminders on for this device and tells the server", async () => {
    const fetchMock = serve();
    render(<RemindersCard device={fakeDevice()} />);
    await userEvent.click(await screen.findByRole("button", { name: "Turn on reminders on this device" }));
    expect(await screen.findByText("On for this device.")).toBeInTheDocument();
    expect(calls(fetchMock, "POST")).toEqual([["/api/v1/reminders/devices", { endpoint: ENDPOINT }]]);
  });

  it("turns them off again and forgets the device on the server", async () => {
    const fetchMock = serve();
    render(<RemindersCard device={fakeDevice({ current: () => Promise.resolve(ENDPOINT) })} />);
    await userEvent.click(await screen.findByRole("button", { name: "Turn off on this device" }));
    expect(await screen.findByText("Off for this device.")).toBeInTheDocument();
    expect(calls(fetchMock, "DELETE")).toEqual([["/api/v1/reminders/devices", { endpoint: ENDPOINT }]]);
  });

  it("says so when notifications aren't allowed", async () => {
    serve();
    render(<RemindersCard device={fakeDevice({ subscribe: () => Promise.reject(new Error("Notifications were not allowed")) })} />);
    await userEvent.click(await screen.findByRole("button", { name: "Turn on reminders on this device" }));
    expect(await screen.findByText("That didn't work. Try again.")).toBeInTheDocument();
  });

  it("explains how to get reminders on an iPhone", async () => {
    serve();
    render(<RemindersCard device={fakeDevice({ support: () => "needs-home-screen" })} />);
    expect(await screen.findByText(/add the app to your Home Screen first/)).toBeInTheDocument();
  });

  it("switches one reminder off and saves the choice, with its time shown", async () => {
    const fetchMock = serve();
    render(<RemindersCard device={fakeDevice()} />);
    const weighIn = await screen.findByRole("checkbox", { name: /Weigh in, every day 08:00/ });
    await userEvent.click(weighIn);
    expect(weighIn).not.toBeChecked();
    expect(calls(fetchMock, "PUT")).toEqual([["/api/v1/reminders/settings", { ...ALL_ON, "weigh-in": false }]]);
  });
});
