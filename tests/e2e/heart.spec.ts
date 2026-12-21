import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { garminSample } from "./garmin-sample";

test("a Garmin sync fills the Heart tab, and syncing again adds nothing", async ({ page, request }) => {
  const first = await request.post("/api/v1/sync/garmin", { data: garminSample() });
  expect(first.ok()).toBe(true);
  expect(await first.json()).toMatchObject({ sessions: 48, skipped: [] });

  await page.goto("/#heart");
  await expect(page.getByRole("heading", { name: /Heart progress/ })).toBeVisible();
  await expect(page.getByText(/Garmin synced/)).toBeVisible();
  await expect(page.getByRole("heading", { name: /Efficiency/ })).toBeVisible();
  await expect(page.getByText(/HRV sat under your normal range/)).toBeVisible();

  await page.getByRole("button", { name: "1Y" }).click();
  await page.getByRole("button", { name: "Swim" }).click();
  const swimRows = await page.getByRole("region", { name: /Recent swims/ }).getByRole("row").count();
  await request.post("/api/v1/sync/garmin", { data: garminSample() });
  await page.reload();
  await page.getByRole("button", { name: "1Y" }).click();
  await page.getByRole("button", { name: "Swim" }).click();
  expect(await page.getByRole("region", { name: /Recent swims/ }).getByRole("row").count()).toBe(swimRows);

  // Trends also holds the Lifts timeframe, which has its own "All".
  await page.getByRole("group", { name: "Sport" }).getByRole("button", { name: "All", exact: true }).click();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
