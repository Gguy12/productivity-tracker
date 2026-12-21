import { isDateKey } from "../../core/dates";
import type { LiftSet } from "../../core/lifts";

// LiftTrack's CSV export (Profile, App and data, Export to CSV). Only this file knows its format.
const REQUIRED = ["date", "exercise_name", "reps", "weight"] as const;
const KG_PER_LB = 0.45359237;

export type ImportError = { line: number; message: string };
export type ParsedCsv = { sets: LiftSet[]; errors: ImportError[] };

/** Splits CSV text into rows of cells, following quotes ("a, b" and "" for a quote). */
function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text.charAt(i);
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell !== "" || row.length > 0) rows.push([...row, cell]);
  return rows;
}

const headerKey = (name: string) =>
  name.trim().toLowerCase().replace(/\s+/g, "_");

type Cells = (name: string) => string;

function parseRow(
  cell: Cells,
): Omit<LiftSet, "setNumber"> & { setNumber: number | null } {
  const date = cell("date").slice(0, 10);
  if (!isDateKey(date)) throw new Error("date is not a real day");
  const exerciseName = cell("exercise_name").trim();
  if (exerciseName === "") throw new Error("exercise_name is empty");

  const reps = Number(cell("reps"));
  if (cell("reps") === "" || !Number.isInteger(reps) || reps < 0)
    throw new Error("reps is not a whole number");

  const unit = cell("unit").toLowerCase() || "kg";
  if (!["kg", "kgs", "lb", "lbs"].includes(unit))
    throw new Error("unit must be kg or lb");
  const weightText = cell("weight");
  const weight = Number(weightText);
  if (weightText !== "" && (!Number.isFinite(weight) || weight < 0))
    throw new Error("weight is not a number");
  const weightKg =
    weightText === ""
      ? null
      : Math.round((unit.startsWith("lb") ? weight * KG_PER_LB : weight) * 10) /
        10;

  const rpeText = cell("rpe");
  const rpe = rpeText === "" ? null : Number(rpeText);
  if (rpe !== null && !(rpe >= 1 && rpe <= 10))
    throw new Error("rpe must be between 1 and 10");

  const setNumberText = cell("set_number");
  const setNumber = setNumberText === "" ? null : Number(setNumberText);
  if (setNumber !== null && !(Number.isInteger(setNumber) && setNumber >= 1))
    throw new Error("set_number must be 1 or more");

  return {
    date,
    workoutName: cell("workout_name").trim(),
    exerciseName,
    setNumber,
    setType: /warm/i.test(cell("set_type")) ? "WARMUP" : "WORKING",
    weightKg,
    reps,
    rpe,
  };
}

export function parseLiftTrackCsv(text: string): ParsedCsv {
  const rows = csvRows(text.replace(/^\uFEFF/, "")).filter((row) =>
    row.some((cell) => cell.trim() !== ""),
  );
  const [header, ...body] = rows;
  if (!header)
    return { sets: [], errors: [{ line: 1, message: "The file is empty" }] };

  const columns = header.map(headerKey);
  const missing = REQUIRED.filter((name) => !columns.includes(name));
  if (missing.length > 0)
    return {
      sets: [],
      errors: [{ line: 1, message: `Missing columns: ${missing.join(", ")}` }],
    };

  const sets: LiftSet[] = [];
  const errors: ImportError[] = [];
  const nextNumber = new Map<string, number>();
  body.forEach((row, index) => {
    const cell: Cells = (name) => (row[columns.indexOf(name)] ?? "").trim();
    try {
      const parsed = parseRow(cell);
      // Without a set_number column, sets are numbered in file order per day and exercise.
      const key = `${parsed.date}|${parsed.exerciseName}`;
      const setNumber = parsed.setNumber ?? (nextNumber.get(key) ?? 0) + 1;
      nextNumber.set(key, setNumber);
      sets.push({ ...parsed, setNumber });
    } catch (error) {
      errors.push({
        line: index + 2,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  });
  return { sets, errors };
}
