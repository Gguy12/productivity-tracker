// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { flushOutbox, pendingPatches, queuePatch } from "./checkin-outbox";

afterEach(() => {
  localStorage.clear();
});

describe("check-in outbox", () => {
  it("merges changes for the same day", () => {
    queuePatch("2026-12-21", { feel: 3 });
    queuePatch("2026-12-21", { feel: 4, morningProtocolDone: true });
    expect(pendingPatches()).toEqual({
      "2026-12-21": { feel: 4, morningProtocolDone: true },
    });
  });

  it("survives a reload because it is kept on the device", () => {
    queuePatch("2026-12-21", { feel: 3 });
    expect(JSON.parse(localStorage.getItem("checkin-outbox") ?? "{}")).toEqual({
      "2026-12-21": { feel: 3 },
    });
  });

  it("sends each day and empties the outbox when the server accepts", async () => {
    queuePatch("2026-12-20", { feel: 2 });
    queuePatch("2026-12-21", { feel: 4 });
    const send = vi
      .fn<(date: string, patch: object) => Promise<void>>()
      .mockResolvedValue(undefined);
    expect(await flushOutbox(send)).toBe(true);
    expect(send).toHaveBeenCalledWith("2026-12-20", { feel: 2 });
    expect(send).toHaveBeenCalledWith("2026-12-21", { feel: 4 });
    expect(pendingPatches()).toEqual({});
  });

  it("keeps what could not be sent", async () => {
    queuePatch("2026-12-21", { feel: 4 });
    const send = vi
      .fn<(date: string, patch: object) => Promise<void>>()
      .mockRejectedValue(new TypeError("offline"));
    expect(await flushOutbox(send)).toBe(false);
    expect(pendingPatches()).toEqual({ "2026-12-21": { feel: 4 } });
  });

  it("keeps a change made while an older one was being sent", async () => {
    queuePatch("2026-12-21", { feel: 3 });
    const send = vi
      .fn<(date: string, patch: object) => Promise<void>>()
      .mockImplementation(() => {
        queuePatch("2026-12-21", { feel: 5 });
        return Promise.resolve();
      });
    await flushOutbox(send);
    expect(pendingPatches()).toEqual({ "2026-12-21": { feel: 5 } });
  });

  it("treats unreadable stored data as empty", () => {
    localStorage.setItem("checkin-outbox", "{broken");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(pendingPatches()).toEqual({});
  });
});
