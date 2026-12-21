import { Hono } from "hono";
import { z } from "zod";
import { isDateKey } from "../../core/dates";
import { MUSCLE_GROUPS, targetBandSchema } from "../../core/lifts";
import type { ImportResult, LiftsView } from "../../core/lifts-view";
import type { Bindings } from "../app";
import {
  loadBodyweights,
  loadMuscleGroups,
  loadSets,
  loadTargets,
  saveMuscleGroup,
  saveTarget,
  upsertSets,
} from "../db/lifts";
import { recordSync } from "../db/heart";
import { parseLiftTrackCsv } from "../lifttrack/csv";
import { LIFTTRACK } from "./heart";
import { BAD_TIME_ZONE, ownerDay } from "../owner-day";

const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
const ERRORS_SHOWN = 20;
const muscleGroupSchema = z.enum(MUSCLE_GROUPS);

export function liftRoutes(now: () => Date) {
  const routes = new Hono<{ Bindings: Bindings }>();

  routes.get("/", async (c) => {
    const today = ownerDay(c, now());
    if (today === null) return c.json(BAD_TIME_ZONE, 500);
    const since = c.req.query("since") ?? null;
    if (since !== null && !isDateKey(since))
      return c.json({ error: "since must be a date as YYYY-MM-DD" }, 400);
    const [sets, bodyweights, targets] = await Promise.all([
      loadSets(c.env.DB, since),
      loadBodyweights(c.env.DB, since),
      loadTargets(c.env.DB),
    ]);
    const exercises = [...new Set(sets.map((s) => s.exerciseName))].sort();
    const view: LiftsView = {
      today,
      sets,
      bodyweights,
      muscleGroups: await loadMuscleGroups(c.env.DB, exercises),
      targets,
    };
    return c.json(view);
  });

  routes.post("/import", async (c) => {
    const text = await c.req.text();
    if (text.length > MAX_IMPORT_BYTES)
      return c.json({ error: "The file is over 2 MB" }, 413);
    const { sets, errors } = parseLiftTrackCsv(text);
    if (sets.length === 0)
      return c.json(
        {
          error: "No sets could be read",
          errors: errors.slice(0, ERRORS_SHOWN),
        },
        400,
      );
    await upsertSets(c.env.DB, sets);
    await recordSync(c.env.DB, LIFTTRACK, now());
    const result: ImportResult = {
      imported: sets.length,
      errorCount: errors.length,
      errors: errors.slice(0, ERRORS_SHOWN),
    };
    return c.json(result);
  });

  routes.put("/muscle-groups/:exercise", async (c) => {
    const body = z
      .object({ muscleGroup: muscleGroupSchema })
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success)
      return c.json(
        { error: `muscleGroup must be one of ${MUSCLE_GROUPS.join(", ")}` },
        400,
      );
    await saveMuscleGroup(
      c.env.DB,
      c.req.param("exercise"),
      body.data.muscleGroup,
    );
    return c.body(null, 204);
  });

  routes.put("/targets/:group", async (c) => {
    const group = muscleGroupSchema.safeParse(c.req.param("group"));
    const band = targetBandSchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (
      !group.success ||
      !band.success ||
      band.data.minSets > band.data.maxSets
    ) {
      return c.json(
        {
          error:
            "Send a muscle group and { minSets, maxSets } with minSets ≤ maxSets",
        },
        400,
      );
    }
    await saveTarget(c.env.DB, group.data, band.data);
    return c.body(null, 204);
  });

  return routes;
}
