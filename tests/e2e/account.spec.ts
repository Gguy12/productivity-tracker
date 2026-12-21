import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("the account screen exports data and deletes it only after typing DELETE", async ({ page }) => {
  await page.goto("/#account");
  await expect(page.getByRole("heading", { level: 1, name: "Account" })).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export all data" }).click();
  expect((await download).suggestedFilename()).toMatch(/^productivity-tracker-export-\d{4}-\d{2}-\d{2}\.json$/);

  const deleteButton = page.getByRole("button", { name: "Delete all data" });
  await expect(deleteButton).toBeDisabled();
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await deleteButton.click();
  await expect(page.getByRole("status")).toHaveText("All data deleted.");
});

test("the account screen has no accessibility violations", async ({ page }) => {
  await page.goto("/#account");
  await expect(page.getByRole("heading", { level: 1, name: "Account" })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
