// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyPlan } from "../../core/week";
import { fakeWeekServer } from "./week-test-server";
import { WeekStartScreen } from "./WeekStartScreen";

const current = { planWeekStart: "2026-12-28", reviewWeekStart: "2026-12-21" };

function serve(lastUpgrade: string | null = null) {
  return fakeWeekServer({
    "/api/v1/weeks/current": current,
    "/api/v1/weeks/2026-12-28/plan": {
      plan: emptyPlan("2026-12-28"),
      lastUpgrade,
    },
  });
}

async function goToStep(name: string) {
  while (!screen.queryByRole("heading", { name: new RegExp(name) })) {
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
  }
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("WeekStartScreen", () => {
  it("plans the coming week and shows last week's system upgrade on top", async () => {
    serve("Pack the gym bag the night before");
    render(<WeekStartScreen />);
    expect(await screen.findByText(/Week 53/)).toBeInTheDocument();
    expect(
      screen.getByText("Pack the gym bag the night before"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Reality check/ }),
    ).toBeInTheDocument();
  });

  it("toggles friction chips", async () => {
    serve();
    render(<WeekStartScreen />);
    const chip = await screen.findByRole("button", { name: "Deload week" });
    await userEvent.click(chip);
    expect(chip).toHaveAttribute("aria-pressed", "true");
  });

  it("can't lock the week until all 3 big rocks are written, then locks it", async () => {
    const { puts } = serve();
    render(<WeekStartScreen />);
    await screen.findByRole("heading", { name: /Reality check/ });
    await goToStep("Targets");
    expect(screen.getByRole("button", { name: "Lock week" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    await userEvent.type(
      screen.getByLabelText("Work or study rock"),
      "Ship the week planner",
    );
    await userEvent.type(
      screen.getByLabelText("Training and fuel rock"),
      "All lifts",
    );
    await userEvent.type(
      screen.getByLabelText("Personal rock"),
      "Read 2 chapters",
    );
    await goToStep("Targets");
    await userEvent.click(screen.getByRole("button", { name: "Lock week" }));

    expect(await screen.findByText(/Locked/)).toBeInTheDocument();
    const locked = puts.at(-1);
    expect(locked?.url).toBe("/api/v1/weeks/2026-12-28/plan");
    expect(locked?.body).toMatchObject({
      bigRocks: [
        { text: "Ship the week planner" },
        { text: "All lifts" },
        { text: "Read 2 chapters" },
      ],
      lockedAtUtc: expect.any(String) as unknown,
    });
  });

  it("allows at most 2 if-then rules", async () => {
    serve();
    render(<WeekStartScreen />);
    await screen.findByRole("heading", { name: /Reality check/ });
    await goToStep("If-then rules");
    await userEvent.click(screen.getByRole("button", { name: "Add a rule" }));
    await userEvent.click(screen.getByRole("button", { name: "Add a rule" }));
    expect(
      screen.queryByRole("button", { name: "Add a rule" }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByLabelText("IF")).toHaveLength(2);
  });

  it("changes targets with steppers", async () => {
    serve();
    render(<WeekStartScreen />);
    await screen.findByRole("heading", { name: /Reality check/ });
    await goToStep("Targets");
    const [moreLifting] = screen.getAllByRole("button", { name: "One more" });
    if (!moreLifting) throw new Error("No stepper");
    await userEvent.click(moreLifting);
    expect(
      screen.getByRole("group", { name: "Lifting sessions" }),
    ).toHaveTextContent("4");
  });

  it("opens offline with an empty plan for this device's week", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockRejectedValue(new TypeError("offline")),
    );
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    render(<WeekStartScreen />);
    expect(
      await screen.findByRole("heading", { name: /Reality check/ }),
    ).toBeInTheDocument();
  });
});
