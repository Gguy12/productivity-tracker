import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const day = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);

// Made-up lifting: 4 sessions a week for 10 weeks, then 1 a week for the last 2, so workouts are slipping.
function slippingCsv(): string {
  const rows = ["date,workout_name,exercise_name,set_type,reps,weight,unit,rpe"];
  for (let week = 1; week <= 12; week++) {
    const sessions = week <= 2 ? 1 : 4;
    for (let s = 0; s < sessions; s++) rows.push(`${day(week * 7 + s)},Home test ${s},Bench Press,working,8,60,kg,`);
  }
  return rows.join("\n");
}

test("Home shows what to focus on, this week and planned against done; Trends shows what is slipping", async ({ page, request }) => {
  const imported = await request.post("/api/v1/lifts/import", { data: slippingCsv(), headers: { "Content-Type": "text/csv" } });
  expect(imported.ok()).toBe(true);

  await page.goto("/");
  await expect(page.getByRole("region", { name: /This week · Workouts/ })).toBeVisible();
  await expect(page.getByRole("region", { name: /Focus on/ })).toBeVisible();
  await expect(page.getByRole("region", { name: /Planned against done/ })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.goto("/#trends");
  // The local database keeps other tests' lifts too, so check that something slipped, not which 3 rank first.
  await expect(page.getByRole("region", { name: /Trends · Slipping/ }).getByRole("heading", { level: 3 }).first()).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("the Week tab switches between Kickoff and Wrap-Up", async ({ page }) => {
  await page.goto("/#week");
  await page.getByRole("link", { name: "Wrap-Up" }).click();
  await expect(page).toHaveURL(/#wrapup$/);
  await expect(page.getByRole("heading", { name: /Week over week/ })).toBeVisible();
});
