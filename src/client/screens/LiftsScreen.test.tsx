// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_TARGET_BANDS, type LiftSet } from "../../core/lifts";
import type { LiftsView } from "../../core/lifts-view";
import { LiftsScreen } from "./LiftsScreen";

function set(
  date: string,
  exerciseName: string,
  weightKg: number,
  reps: number,
  setNumber: number,
  rpe: number | null = 8,
): LiftSet {
  return {
    date,
    workoutName: "Push A",
    exerciseName,
    setNumber,
    setType: "WORKING",
    weightKg,
    reps,
    rpe,
  };
}

const view: LiftsView = {
  today: "2026-12-21",
  sets: [
    set("2026-12-07", "Bench press", 80, 5, 1),
    set("2026-12-14", "Bench press", 82.5, 5, 1),
    set("2026-12-21", "Bench press", 85, 5, 1),
    set("2026-12-21", "Bench press", 85, 4, 2, null),
    set("2026-12-21", "Squat", 100, 5, 1),
  ],
  bodyweights: [{ date: "2026-12-20", bodyweightKg: 70 }],
  muscleGroups: [
    { exerciseName: "Bench press", muscleGroup: "chest", guessed: true },
    { exerciseName: "Squat", muscleGroup: "quads", guessed: false },
  ],
  targets: DEFAULT_TARGET_BANDS,
};

function serve(body: LiftsView, importAnswer?: unknown) {
  const fetchMock = vi.fn<typeof fetch>((_input, init) =>
    Promise.resolve(
      new Response(
        JSON.stringify(init?.method === "POST" ? importAnswer : body),
      ),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("LiftsScreen", () => {
  it("shows the most-trained lift's latest estimated 1RM", async () => {
    serve(view);
    render(<LiftsScreen />);
    expect(
      await screen.findByRole("button", { name: "Bench press", pressed: true }),
    ).toBeInTheDocument();
    expect(screen.getByText("99")).toBeInTheDocument(); // 85 × (1 + 5/30)
    expect(screen.getByText("+6.3% in this timeframe")).toBeInTheDocument();
  });

  it("switches to kilograms per kilogram of body weight", async () => {
    serve(view);
    render(<LiftsScreen />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Per kg body weight" }),
    );
    expect(screen.getByText("1.42")).toBeInTheDocument(); // 99.2 / 70
  });

  it("offers the chart as a table", async () => {
    serve(view);
    render(<LiftsScreen />);
    const [toTable] = await screen.findAllByRole("button", {
      name: "Show table",
    });
    if (!toTable) throw new Error("No table toggle");
    await userEvent.click(toTable);
    const figure = toTable.closest("figure");
    if (!figure) throw new Error("No figure");
    expect(
      within(figure).getByRole("cell", { name: "2026-12-07" }),
    ).toBeInTheDocument();
  });

  it("counts this week's working sets per muscle and says which aren't counted", async () => {
    serve(view);
    render(<LiftsScreen />);
    // Chest: only the 12-21 set with RPE counts; 12-14 is outside the 7 days.
    expect((await screen.findByText("Chest")).closest("li")).toHaveTextContent(
      "1 / 10–20",
    );
    expect(
      screen.getByText("1 working sets have no RPE, so they aren't counted."),
    ).toBeInTheDocument();
  });

  it("opens a session to show every set", async () => {
    serve(view);
    render(<LiftsScreen />);
    const table = await screen.findByRole("table");
    const [latest] = within(table).getAllByRole("button", { name: "Push A" });
    if (!latest) throw new Error("No session");
    await userEvent.click(latest);
    expect(
      screen.getByText("Squat #1: 100 kg × 5 @ RPE 8"),
    ).toBeInTheDocument();
  });

  it("narrows to the timeframe", async () => {
    serve(view);
    render(<LiftsScreen />);
    await screen.findByText("99");
    await userEvent.click(screen.getByRole("button", { name: "4W" }));
    expect(screen.getByRole("button", { name: "4W" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("asks for an import when there are no lifts, and reports what it imported", async () => {
    const fetchMock = serve(
      { ...view, sets: [], muscleGroups: [] },
      {
        imported: 3,
        errorCount: 1,
        errors: [{ line: 5, message: "date is not a real day" }],
      },
    );
    render(<LiftsScreen />);
    const input = await screen.findByLabelText("Import LiftTrack CSV");
    await userEvent.upload(
      input,
      new File(["date,exercise_name,reps,weight\n"], "lifttrack.csv", {
        type: "text/csv",
      }),
    );
    expect(
      await screen.findByText("Line 5: date is not a real day"),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/lifts/import",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("offers a retry when loading fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockRejectedValue(new TypeError("offline")),
    );
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<LiftsScreen />);
    expect(
      await screen.findByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
  });
});
