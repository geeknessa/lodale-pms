import { test, expect } from "@playwright/test";

async function loginAs(page, label, urlRegex) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Demo accounts/i }).click();
  await page.getByRole("button", { name: label }).click();
  await page.waitForURL(urlRegex, { timeout: 20000 });
}

test.describe("Dashboard Tour Spotlight & Mobile Sheet", () => {
  test("Landlord tour opens at 1440px, steps through, and closes", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAs(page, "Landlord (Deji)", /\/dashboard\/landlord\/home/);

    const tourBtn = page.getByRole("button", { name: /Take a Tour/i });
    await expect(tourBtn).toBeVisible();
    await tourBtn.click();

    const dialog = page.getByRole("dialog", { name: /Workspace Tour/i });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Step 1 of 3");
    await dialog.getByRole("button", { name: "Next" }).click();
    await expect(dialog).toContainText("Step 2 of 3");
    await dialog.getByRole("button", { name: "Next" }).click();
    await expect(dialog).toContainText("Step 3 of 3");
    await dialog.getByRole("button", { name: /Finish Tour/i }).click();
    await expect(dialog).toBeHidden();
  });

  test("Tenant tour renders bottom sheet at 390px via Restart tours", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, /Tenant \(Babajide\)/i, /\/dashboard\/tenant\/home/);

    await page.getByRole("button", { name: /Account menu/i }).click();
    await page.getByRole("button", { name: /Restart tours/i }).click();

    const dialog = page.getByRole("dialog", { name: /Workspace Tour/i });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Step 1 of 3");
    await dialog.getByRole("button", { name: /Close tour/i }).click();
    await expect(dialog).toBeHidden();
  });

  test("Admin dashboard hides Take a Tour", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAs(page, /Admin/i, /\/admin\/overview/);

    await expect(page.getByRole("button", { name: /Take a Tour/i })).toHaveCount(0);
  });
});

