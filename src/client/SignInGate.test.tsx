// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SignInGate } from "./SignInGate";

const fetchMock = vi.fn<typeof fetch>();
const respondWith = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

function renderGate() {
  render(
    <SignInGate>
      <p>The app</p>
    </SignInGate>,
  );
}

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("SignInGate", () => {
  it("shows the app when signed in", async () => {
    fetchMock.mockReturnValue(respondWith({ demo: false }));
    renderGate();
    expect(await screen.findByText("The app")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/me");
  });

  it("asks to sign in with Google when not signed in", async () => {
    fetchMock.mockReturnValue(respondWith({ error: "Login required" }, 401));
    renderGate();
    const link = await screen.findByRole("link", {
      name: "Sign in with Google",
    });
    expect(link).toHaveAttribute("href", "/api/v1/auth/google");
    expect(screen.queryByText("The app")).not.toBeInTheDocument();
  });

  it("says when a Google account that isn't the owner's tried to sign in", async () => {
    window.history.replaceState(null, "", "/?signin=denied");
    fetchMock.mockReturnValue(respondWith({ error: "Login required" }, 401));
    renderGate();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That Google account can't open this app.",
    );
  });

  it("says when sign-in failed", async () => {
    window.history.replaceState(null, "", "/?signin=failed");
    fetchMock.mockReturnValue(respondWith({ error: "Login required" }, 401));
    renderGate();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Sign-in didn't finish. Try again.",
    );
  });

  it("shows loading while checking", () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    renderGate();
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
  });

  it("offers a retry when the server can't be reached", async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockReturnValue(respondWith({ demo: false }));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    renderGate();
    await userEvent.click(
      await screen.findByRole("button", { name: "Try again" }),
    );
    expect(await screen.findByText("The app")).toBeInTheDocument();
  });
});
