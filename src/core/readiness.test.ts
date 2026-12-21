import { describe, expect, it } from "vitest";
import {
  readinessFor,
  recoveryBaselineFor,
  type DailyRecovery,
  type RecoveryBaseline,
} from "./readiness";

const steady: RecoveryBaseline = {
  hrv7dMs: 60,
  hrvBaselineMs: 60,
  restingHrBpm: 50,
  restingHrBaselineBpm: 50,
};
const missing: RecoveryBaseline = {
  hrv7dMs: null,
  hrvBaselineMs: null,
  restingHrBpm: null,
  restingHrBaselineBpm: null,
};

describe("readinessFor", () => {
  it("says push when the owner feels fine and recovery is in its normal range", () => {
    expect(readinessFor(4, steady).status).toBe("push");
  });

  it("says auto-regulate when 7-day HRV is more than 7% under the 30-day baseline", () => {
    const result = readinessFor(4, { ...steady, hrv7dMs: 55 });
    expect(result.status).toBe("auto-regulate");
    expect(result.reasons).toContain(
      "7-day HRV 55 ms is 8% under your 30-day 60 ms",
    );
  });

  it("does not react to HRV exactly 7% under baseline", () => {
    expect(readinessFor(4, { ...steady, hrv7dMs: 55.8 }).status).toBe("push");
  });

  it("says auto-regulate when resting HR is 5 bpm or more over baseline", () => {
    const result = readinessFor(4, { ...steady, restingHrBpm: 55 });
    expect(result.status).toBe("auto-regulate");
    expect(result.reasons).toContain(
      "Resting HR 55 bpm is 5 over your 30-day 50 bpm",
    );
  });

  it("says auto-regulate when the owner feels bad but the numbers look fine", () => {
    const result = readinessFor(2, steady);
    expect(result.status).toBe("auto-regulate");
    expect(result.reasons).toContain("You feel 2 of 5");
  });

  it("says rest when the owner feels bad and a number agrees", () => {
    expect(readinessFor(1, { ...steady, hrv7dMs: 50 }).status).toBe("rest");
  });

  it("says rest when HRV and resting HR both say so, however the owner feels", () => {
    expect(
      readinessFor(5, { ...steady, hrv7dMs: 50, restingHrBpm: 58 }).status,
    ).toBe("rest");
  });

  it("goes by feel alone and says so when recovery data is missing", () => {
    const result = readinessFor(4, missing);
    expect(result.status).toBe("push");
    expect(result.reasons).toContain(
      "HRV and resting HR are missing, so this is based on feel only",
    );
  });

  it("never calls a missing number normal", () => {
    const result = readinessFor(4, { ...steady, restingHrBpm: null });
    expect(result.reasons).toEqual([
      "You feel 4 of 5",
      "HRV is in your normal range",
      "Resting HR is missing",
    ]);
  });

  it("explains a push with the numbers behind it", () => {
    expect(readinessFor(4, steady).reasons).toEqual([
      "You feel 4 of 5",
      "HRV and resting HR are in your normal range",
    ]);
  });
});

describe("recoveryBaselineFor", () => {
  function days(
    count: number,
    make: (i: number) => Partial<DailyRecovery>,
  ): DailyRecovery[] {
    return Array.from({ length: count }, (_, i) => {
      const day = new Date(Date.UTC(2026, 11, 21 - i));
      return {
        date: day.toISOString().slice(0, 10),
        hrvMs: null,
        restingHrBpm: null,
        ...make(i),
      };
    });
  }

  it("averages the last 7 days of HRV and the last 30 days for the baseline", () => {
    const history = days(30, (i) => ({
      hrvMs: i < 7 ? 50 : 64,
      restingHrBpm: 50,
    }));
    const result = recoveryBaselineFor(history, "2026-12-21");
    expect(result.hrv7dMs).toBe(50);
    expect(result.hrvBaselineMs).toBeCloseTo((7 * 50 + 23 * 64) / 30);
  });

  it("uses today's resting HR, not an average", () => {
    const history = days(30, (i) => ({ restingHrBpm: i === 0 ? 57 : 50 }));
    expect(recoveryBaselineFor(history, "2026-12-21").restingHrBpm).toBe(57);
  });

  it("leaves numbers missing when there are too few days to trust them", () => {
    const history = days(9, () => ({ hrvMs: 60, restingHrBpm: 50 }));
    const result = recoveryBaselineFor(history, "2026-12-21");
    expect(result.hrvBaselineMs).toBeNull();
    expect(result.restingHrBaselineBpm).toBeNull();
    expect(result.hrv7dMs).toBe(60);
  });

  it("needs at least 3 HRV readings in the last 7 days", () => {
    const history = days(30, (i) => ({ hrvMs: i < 2 || i >= 7 ? 60 : null }));
    expect(recoveryBaselineFor(history, "2026-12-21").hrv7dMs).toBeNull();
  });

  it("ignores days after today and before the 30-day window", () => {
    const history = [
      { date: "2026-12-22", hrvMs: 999, restingHrBpm: 99 },
      { date: "2026-11-01", hrvMs: 999, restingHrBpm: 99 },
      ...days(30, () => ({ hrvMs: 60, restingHrBpm: 50 })),
    ];
    const result = recoveryBaselineFor(history, "2026-12-21");
    expect(result.hrv7dMs).toBe(60);
    expect(result.hrvBaselineMs).toBe(60);
  });

  it("returns all missing for no data", () => {
    expect(recoveryBaselineFor([], "2026-12-21")).toEqual(missing);
  });
});
