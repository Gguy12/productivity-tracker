import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// A 1x1 transparent PNG, so the map never asks the real tile server.
const BLANK_TILE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");

test("a reminder can come near a place picked on the map, between chosen hours", async ({ page }) => {
  await page.route("https://tile.openstreetmap.org/**", (route) => route.fulfill({ body: BLANK_TILE, contentType: "image/png" }));
  await page.goto("/#account");
  const card = page.getByRole("region", { name: /Update times/ });
  const comes = card.getByRole("group", { name: "Missed workout reminder comes" });
  // The local database keeps earlier runs' settings; start from the hour.
  await comes.getByRole("button", { name: "At a time" }).click();

  await comes.getByRole("button", { name: "Near a place" }).click();
  const dialog = page.getByRole("dialog", { name: /Missed workout reminder/ });
  const map = dialog.getByRole("application", { name: /Map/ });
  await expect(map).toBeVisible();
  await map.click();
  await expect(dialog.getByText(/Within 1 km of the pinned place/)).toBeVisible();
  expect((await new AxeBuilder({ page }).include('[role="dialog"]').analyze()).violations).toEqual([]);
  await dialog.getByRole("button", { name: "Use this place" }).click();

  await expect(dialog).toBeHidden();
  await expect(card.getByText(/Within 1 km of the pinned place/)).toBeVisible();
  await card.getByLabel("Missed workout reminder from").selectOption("6");
  await card.getByLabel("Missed workout reminder until").selectOption("10");
  await page.reload();
  await expect(page.getByLabel("Missed workout reminder from")).toHaveValue("6");

  await page.getByRole("group", { name: "Missed workout reminder comes" }).getByRole("button", { name: "At a time" }).click();
  await expect(page.getByLabel("Missed workout reminder at")).toBeVisible();
});
