import { expect, test } from "@playwright/test";

test("the daily check-in reveals readiness after one tap and is still there after a reload", async ({ page }) => {
  await page.goto("/");
  // Overview also has a "Morning protocol" chip in the consistency map, so look inside the check-in only.
  const checkIn = page.getByRole("region", { name: /Check-in/ });
  await expect(page.getByText("Tap how you feel first")).toBeVisible();

  await page.getByRole("radio", { name: "4" }).click();
  await expect(page.getByRole("group", { name: "Status" })).toContainText(/Push|Auto-regulate|Rest/);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  await checkIn.getByRole("button", { name: "Morning protocol" }).click();
  await expect(checkIn.getByRole("button", { name: "Morning protocol" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("radio", { name: "4" })).toBeChecked();
  await expect(checkIn.getByRole("button", { name: "Morning protocol" })).toHaveAttribute("aria-pressed", "true");
});
