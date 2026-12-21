import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function next(page: Page, times: number) {
  for (let i = 0; i < times; i++) await page.getByRole("button", { name: "Next" }).click();
}

async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

test("week start: write 3 big rocks and lock the week", async ({ page }) => {
  await page.goto("/#start");
  // The local database keeps the last run's plan; unlock it to start over.
  const unlock = page.getByRole("button", { name: "Unlock to edit" });
  const reality = page.getByRole("heading", { name: /Reality check/ });
  await expect(unlock.or(reality)).toBeVisible();
  if (await unlock.isVisible()) await unlock.click();

  await expect(reality).toBeVisible();
  await expectNoAxeViolations(page);
  await next(page, 1);
  await page.getByLabel("Work or study rock").fill("Ship the planner");
  await page.getByLabel("Training and fuel rock").fill("All lifts");
  await page.getByLabel("Personal rock").fill("Read");
  await next(page, 2);
  await page.getByRole("button", { name: "Lock week" }).click();
  await expect(page.getByRole("heading", { name: /Locked/ })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: /Locked/ })).toBeVisible();
  await expect(page.getByText("Ship the planner")).toBeVisible();
});

test("week end: walk the 5 steps and save the debrief", async ({ page }) => {
  await page.goto("/#end");
  await expect(page.getByRole("heading", { name: /Scorecard/ })).toBeVisible();
  await expectNoAxeViolations(page);
  await next(page, 1);
  await expect(page.getByRole("heading", { name: /Misses/ })).toBeVisible();
  await expectNoAxeViolations(page);
  await next(page, 1);
  await page.getByRole("radiogroup", { name: "Focus and discipline" }).getByRole("radio", { name: "4" }).click();
  await next(page, 2);
  await page.getByRole("button", { name: /Save debrief|Save again/ }).click();
  await expect(page.getByText(/^Saved\. Next week/)).toBeVisible();
});
