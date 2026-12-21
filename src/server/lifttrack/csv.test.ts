import { describe, expect, it } from "vitest";
import { parseLiftTrackCsv } from "./csv";

const HEADER = "date,workout_name,exercise_name,set_type,reps,weight,unit,rpe";

describe("parseLiftTrackCsv", () => {
  it("reads sets and numbers them per exercise and day", () => {
    const csv = [
      HEADER,
      "2026-12-01,Push A,Bench Press,working,5,80,kg,8",
      "2026-12-01,Push A,Bench Press,working,5,80,kg,8.5",
      "2026-12-01,Push A,Lateral Raise,warmup,12,6,kg,",
    ].join("\n");
    const { sets, errors } = parseLiftTrackCsv(csv);
    expect(errors).toEqual([]);
    expect(sets).toEqual([
      {
        date: "2026-12-01",
        workoutName: "Push A",
        exerciseName: "Bench Press",
        setNumber: 1,
        setType: "WORKING",
        weightKg: 80,
        reps: 5,
        rpe: 8,
      },
      {
        date: "2026-12-01",
        workoutName: "Push A",
        exerciseName: "Bench Press",
        setNumber: 2,
        setType: "WORKING",
        weightKg: 80,
        reps: 5,
        rpe: 8.5,
      },
      {
        date: "2026-12-01",
        workoutName: "Push A",
        exerciseName: "Lateral Raise",
        setNumber: 1,
        setType: "WARMUP",
        weightKg: 6,
        reps: 12,
        rpe: null,
      },
    ]);
  });

  it("converts pounds to kilograms", () => {
    const { sets } = parseLiftTrackCsv(
      `${HEADER}\n2026-12-01,Pull,Row,working,8,100,lb,7`,
    );
    expect(sets[0]?.weightKg).toBe(45.4);
  });

  it("accepts columns in any order, a set_number column, quoted names and a timestamp date", () => {
    const csv =
      'Exercise Name,Date,Reps,Weight,Set Number\n"Press, Seated",2026-12-01T18:30:00,10,40,3';
    const { sets, errors } = parseLiftTrackCsv(csv);
    expect(errors).toEqual([]);
    expect(sets[0]).toMatchObject({
      exerciseName: "Press, Seated",
      date: "2026-12-01",
      setNumber: 3,
      weightKg: 40,
      workoutName: "",
      setType: "WORKING",
    });
  });

  it("treats an empty weight as body weight", () => {
    expect(
      parseLiftTrackCsv(`${HEADER}\n2026-12-01,Pull,Pull-up,working,8,,kg,8`)
        .sets[0]?.weightKg,
    ).toBeNull();
  });

  it("skips bad rows and says which line and why", () => {
    const csv = [
      HEADER,
      "2026-13-01,A,Bench,working,5,80,kg,8",
      "2026-12-01,A,Bench,working,five,80,kg,8",
      "2026-12-01,A,Bench,working,5,80,stone,8",
      "2026-12-01,A,Bench,working,5,80,kg,8",
    ].join("\n");
    const { sets, errors } = parseLiftTrackCsv(csv);
    expect(sets).toHaveLength(1);
    expect(errors).toEqual([
      { line: 2, message: "date is not a real day" },
      { line: 3, message: "reps is not a whole number" },
      { line: 4, message: "unit must be kg or lb" },
    ]);
  });

  it("refuses a file without the needed columns", () => {
    expect(parseLiftTrackCsv("name,when\nx,y").errors).toEqual([
      {
        line: 1,
        message: "Missing columns: date, exercise_name, reps, weight",
      },
    ]);
  });

  it("returns nothing for an empty file", () => {
    expect(parseLiftTrackCsv("")).toEqual({
      sets: [],
      errors: [{ line: 1, message: "The file is empty" }],
    });
  });
});
