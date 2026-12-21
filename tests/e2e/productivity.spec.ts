import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("Productivity: run a planned deep work timer, finish it early and review it", async ({ page }) => {
  // Plan this week's deep work through the API with a fresh id, so earlier runs in the local database don't matter.
  const { weekStart } = (await (await page.request.get("/api/v1/work")).json()) as { weekStart: string };
  const { plan } = (await (await page.request.get(`/api/v1/weeks/${weekStart}/plan`)).json()) as { plan: Record<string, unknown> };
  const title = `E2E block ${Date.now()}`;
  const work = { deepGoal: "Test the timers", deepSessions: [{ id: crypto.randomUUID(), title }], shallowTasks: [] };
  expect((await page.request.put(`/api/v1/weeks/${weekStart}/plan`, { data: { ...plan, work } })).ok()).toBe(true);

  await page.goto("/#productivity");
  // A timer left running by an earlier run blocks starting a new one.
  const cancel = page.getByRole("button", { name: "Cancel timer" });
  const start = page.getByRole("button", { name: `Start ${title}` });
  await expect(cancel.or(start)).toBeVisible();
  if (await cancel.isVisible()) await cancel.click();

  await expect(page.getByRole("region", { name: /Deep work · This week/ })).toContainText("Goal: Test the timers");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await start.click();
  await expect(page.getByRole("timer", { name: "Time left" })).toHaveText(/^[23]:\d\d:\d\d$/);
  await page.getByRole("button", { name: "Finish early" }).click();

  const review = page.getByRole("region", { name: `Review · ${title}` });
  await review.getByRole("button", { name: "All of it" }).click();
  await review.getByRole("radiogroup", { name: /How deep was your focus/ }).getByRole("radio", { name: "5" }).click();
  await review.getByRole("group", { name: "Phone out of reach?" }).getByRole("button", { name: "Yes" }).click();
  await review.getByRole("button", { name: "About right" }).click();
  await review.getByRole("radiogroup", { name: /Energy left/ }).getByRole("radio", { name: "4" }).click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await review.getByRole("button", { name: "Save review" }).click();

  await expect(page.getByRole("region", { name: /Deep work · Sessions/ })).toContainText("Done");
});
