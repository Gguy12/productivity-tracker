import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("opening the app shows today's plan and last night's recovery from demo data", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Last night" })).toBeVisible();
  await expect(page.getByText("Sleep")).toBeVisible();
  await expect(page.getByText(/^Synced /)).toBeVisible();
});

test("the Today screen has no accessibility violations", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
