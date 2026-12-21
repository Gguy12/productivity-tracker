// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountScreen } from "./AccountScreen";

const fetchMock = vi.fn<typeof fetch>();
const noContent = () => Promise.resolve(new Response(null, { status: 204 }));
const reload = vi.fn<() => void>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  fetchMock.mockReset();
  reload.mockReset();
  vi.unstubAllGlobals();
});

describe("AccountScreen", () => {
  it("offers all data as a download", () => {
    render(<AccountScreen reload={reload} />);
    expect(screen.getByRole("link", { name: "Export all data" })).toHaveAttribute("href", "/api/v1/export");
  });

  it("keeps the delete button off until DELETE is typed", async () => {
    render(<AccountScreen reload={reload} />);
    const button = screen.getByRole("button", { name: "Delete all data" });
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Type DELETE to confirm"), "DELETE");
    expect(button).toBeEnabled();
  });

  it("deletes all data and says so", async () => {
    fetchMock.mockReturnValue(noContent());
    render(<AccountScreen reload={reload} />);
    await userEvent.type(screen.getByLabelText("Type DELETE to confirm"), "DELETE");
    await userEvent.click(screen.getByRole("button", { name: "Delete all data" }));
    expect(await screen.findByRole("status")).toHaveTextContent("All data deleted.");
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/data", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: "DELETE" }),
    });
  });

  it("says when deleting failed", async () => {
    fetchMock.mockReturnValue(Promise.resolve(new Response(null, { status: 500 })));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<AccountScreen reload={reload} />);
    await userEvent.type(screen.getByLabelText("Type DELETE to confirm"), "DELETE");
    await userEvent.click(screen.getByRole("button", { name: "Delete all data" }));
    // Scoped to the delete card: the LiftTrack card on the same screen shows its own error with this mock.
    const deleteCard = screen.getByRole("region", { name: /Delete all data/ });
    expect(await within(deleteCard).findByRole("alert")).toHaveTextContent("Couldn't delete. Nothing was removed; try again.");
  });

  it("signs out and goes back to the sign-in screen", async () => {
    fetchMock.mockReturnValue(noContent());
    render(<AccountScreen reload={reload} />);
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/auth/sign-out", { method: "POST" });
    expect(reload).toHaveBeenCalled();
  });
});
