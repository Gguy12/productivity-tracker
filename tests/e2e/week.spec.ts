import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function next(page: Page, times: number) {
  for (let i = 0; i < times; i++) await page.getByRole("button", { name: "Next" }).click();
}

async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

test("Kickoff: write 3 big rocks and lock the week", async ({ page }) => {
  await page.goto("/#kickoff");
  // The local database keeps the last run's plan; unlock it to start over.
  const unlock = page.getByRole("button", { name: "Unlock to edit" });
  const reality = page.getByRole("heading", { name: /Reality check/ });
  await expect(unlock.or(reality)).toBeVisible();
  if (await unlock.isVisible()) await unlock.click();

  await expect(reality).toBeVisible();
  await expectNoAxeViolations(page);
  await next(page, 1);
  await page.getByLabel("Work or study rock").fill("Ship the planner");
  await page.getByLabel("Training rock").fill("All lifts");
  await page.getByLabel("Personal rock").fill("Read");
  await next(page, 2);
  await page.getByRole("button", { name: "Lock week" }).click();
  await expect(page.getByRole("heading", { name: /Locked/ })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: /Locked/ })).toBeVisible();
  await expect(page.getByText("Ship the planner")).toBeVisible();
});

test("Wrap-Up: walk the 5 steps and save the debrief", async ({ page }) => {
  await page.goto("/#wrapup");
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

test("the Week tab opens on the 7 days, Sunday first, with today open", async ({ page }) => {
  await page.goto("/#week");
  const days = page.getByRole("group", { name: "Days" }).getByRole("button");
  await expect(days).toHaveCount(7);
  await expect(days.first()).toContainText("Sun");
  await expect(page.getByRole("button", { pressed: true }).filter({ hasText: /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)/ })).toHaveCount(1);
  await expectNoAxeViolations(page);
});
