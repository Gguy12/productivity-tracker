import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Made-up training, ten weeks of it, in LiftTrack's export format.
const SAMPLE_CSV = fileURLToPath(new URL("./fixtures/lifttrack-sample.csv", import.meta.url));

test("importing a LiftTrack CSV fills the Lifts tab, and importing it again adds nothing", async ({ page }) => {
  await page.goto("/#lifts");
  await expect(page.getByRole("heading", { name: /Lift progress/ })).toBeVisible();

  await page.getByLabel("Import LiftTrack CSV").setInputFiles(SAMPLE_CSV);
  await expect(page.getByText(/Imported \d+ sets/)).toBeVisible();
  await expect(page.getByRole("heading", { name: /Anchor lifts/ })).toBeVisible();
  // Trends holds both Lifts and Heart, each with its own timeframe.
  await page.getByRole("group", { name: "Lifts timeframe" }).getByRole("button", { name: "All" }).click();

  const sessionsBefore = await page.getByRole("table").last().getByRole("row").count();
  await page.getByLabel("Import LiftTrack CSV").setInputFiles(SAMPLE_CSV);
  await expect(page.getByText(/Imported \d+ sets/)).toBeVisible();
  expect(await page.getByRole("table").last().getByRole("row").count()).toBe(sessionsBefore);

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
