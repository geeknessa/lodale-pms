import { test, expect } from "@playwright/test";

test.describe("Browser Reset Tools", () => {
  test("/reset clears localStorage, sessionStorage, and redirects to /login", async ({ page }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Demo accounts/i }).click();
    await page.getByRole("button", { name: "Tenant (Babajide)" }).click();
    await page.waitForURL(/\/dashboard\/tenant\/home/, { timeout: 20000 });

    // Plant custom markers in both storages
    await page.evaluate(() => {
      localStorage.setItem("lodale_test_marker", "should_be_wiped");
      sessionStorage.setItem("lodale_session_marker", "should_be_wiped");
    });

    await page.goto("/reset", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /Clear this device/i })).toBeVisible();
    await page.getByRole("button", { name: /Erase browser data/i }).click();
    await page.waitForURL(/\/login/, { timeout: 15000 });

    const remaining = await page.evaluate(() => ({
      localMarker: localStorage.getItem("lodale_test_marker"),
      sessionMarker: sessionStorage.getItem("lodale_session_marker"),
      token: sessionStorage.getItem("lodale_token") || localStorage.getItem("lodale_token"),
      version: localStorage.getItem("lodale_storage_version"),
    }));
    expect(remaining.localMarker).toBeNull();
    expect(remaining.sessionMarker).toBeNull();
    expect(remaining.token).toBeNull();
    expect(remaining.version).toBeTruthy();
  });

  test("Avatar menu 'Sign out and clear this device' wipes storage and returns to /login", async ({ page }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Demo accounts/i }).click();
    await page.getByRole("button", { name: "Landlord (Deji)" }).click();
    await page.waitForURL(/\/dashboard\/landlord\/home/, { timeout: 20000 });

    await page.evaluate(() => {
      localStorage.setItem("lodale_avatar_reset_check", "1");
    });

    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("button", { name: /Sign out and clear this device/i }).click();
    await page.waitForURL(/\/login/, { timeout: 15000 });

    const marker = await page.evaluate(() => localStorage.getItem("lodale_avatar_reset_check"));
    expect(marker).toBeNull();
  });

  test("Stale lodale_storage_version triggers automatic one-time wipe on boot", async ({ page }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
      localStorage.setItem("lodale_storage_version", "stale-v0");
      localStorage.setItem("lodale_stale_key", "old-data");
    });

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /Sign in/i })).toBeVisible({ timeout: 15000 });

    const check = await page.evaluate(() => ({
      staleKey: localStorage.getItem("lodale_stale_key"),
      version: localStorage.getItem("lodale_storage_version"),
    }));
    expect(check.staleKey).toBeNull();
    expect(check.version).not.toBe("stale-v0");
  });
});
