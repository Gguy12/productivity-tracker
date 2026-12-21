import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("number keys switch tabs and C puts focus on the check-in", async ({ page }) => {
  await page.goto("/#trends");
  await expect(page.getByRole("navigation").first()).toBeVisible();
  await page.keyboard.press("3");
  await expect(page).toHaveURL(/#week$/);
  await page.keyboard.press("c");
  await expect(page).toHaveURL(/#checkin$/);
  const checkIn = page.getByRole("region", { name: /Check-in/ });
  // The chosen score takes focus, or the first one when none is chosen yet.
  const feel = checkIn.getByRole("radiogroup", { name: "How do you feel?" });
  await expect(feel.locator('[role="radio"]:focus')).toHaveCount(1);
});

test("light mode stays on after a reload and passes the accessibility check", async ({ page }) => {
  await page.goto("/#account");
  await page.getByRole("main").getByRole("button", { name: "Light mode" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const screens = [
    ["#home", /Check-in/],
    ["#trends", /Slipping/],
    ["#heart", /Heart progress/],
    ["#wrapup", /Week over week/],
  ] as const;
  for (const [hash, heading] of screens) {
    await page.goto(`/${hash}`);
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  }
});

test("the app can be installed: manifest and offline worker are served", async ({ request }) => {
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBe(true);
  expect(await manifest.json()).toMatchObject({
    display: "standalone",
    start_url: "/",
  });
  expect((await request.get("/sw.js")).ok()).toBe(true);
});
