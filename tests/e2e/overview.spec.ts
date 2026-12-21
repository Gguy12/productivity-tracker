import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { z } from "zod";
import { weekPlanSchema, withRock } from "../../src/core/week";

const planAnswer = z.object({ plan: weekPlanSchema });

async function loadPlan(request: APIRequestContext, url: string) {
  return planAnswer.parse(await (await request.get(url)).json()).plan;
}

function mondayOfToday(): string {
  const now = new Date();
  const daysSinceMonday = (now.getUTCDay() + 6) % 7;
  return new Date(now.getTime() - daysSinceMonday * 86_400_000).toISOString().slice(0, 10);
}

test("Overview shows the lead-versus-lag cards, and a big rock ticked there stays ticked", async ({ page, request }) => {
  // The dev server's owner time zone is UTC, so this week's Monday in UTC is the plan's week.
  const planUrl = `/api/v1/weeks/${mondayOfToday()}/plan`;
  const plan = ([0, 1, 2] as const).reduce((p, i) => withRock(p, i, { text: `Overview test rock ${i + 1}`, done: false }), await loadPlan(request, planUrl));
  expect((await request.put(planUrl, { data: plan })).ok()).toBe(true);

  await page.goto("/#overview");
  await expect(page.getByRole("region", { name: /Lean bulk/ })).toBeVisible();
  await expect(page.getByRole("region", { name: /Aerobic engine/ })).toBeVisible();
  await expect(page.getByRole("region", { name: /12-week consistency/ })).toBeVisible();

  await page.getByRole("checkbox", { name: /Overview test rock 1/ }).check();
  await expect(page.getByRole("checkbox", { name: /Overview test rock 1/ })).toBeChecked();
  await expect.poll(async () => (await loadPlan(request, planUrl)).bigRocks[0].done).toBe(true);
  await page.reload();
  await expect(page.getByRole("checkbox", { name: /Overview test rock 1/ })).toBeChecked();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
