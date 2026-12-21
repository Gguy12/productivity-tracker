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

test("Home shows this week, what is slipping and planned against done, with no accessibility issues", async ({ page, request }) => {
  const imported = await request.post("/api/v1/lifts/import", { data: slippingCsv(), headers: { "Content-Type": "text/csv" } });
  expect(imported.ok()).toBe(true);

  await page.goto("/");
  await expect(page.getByRole("region", { name: /This week · Workouts/ })).toBeVisible();
  await expect(page.getByRole("region", { name: /Trends · Slipping/ }).getByRole("region", { name: "Workouts done" })).toBeVisible();
  await expect(page.getByRole("region", { name: /Planned against done/ })).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test("the Week tab switches between Week start and Week end", async ({ page }) => {
  await page.goto("/#week");
  await page.getByRole("link", { name: "Week end" }).click();
  await expect(page).toHaveURL(/#end$/);
  await expect(page.getByRole("heading", { name: /Week over week/ })).toBeVisible();
});
