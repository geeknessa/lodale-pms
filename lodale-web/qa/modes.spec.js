import { test, expect } from "@playwright/test";

test.describe("Runtime Mode & Secret Hygiene", () => {
  test("Mock mode shows MOCK data chip, Demo accounts panel, and exposes no Paystack secret key", async ({
    page,
  }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: /Demo accounts/i })).toBeVisible({ timeout: 15000 });

    // Dev mode chip should indicate MOCK data
    await expect(page.getByText("MOCK data")).toBeVisible();

    // Ensure no Paystack secret key prefix ever appears in DOM or inline scripts
    const leaked = await page.evaluate(() => {
      const html = document.documentElement.innerHTML || "";
      return /sk_(test|live)_[A-Za-z0-9]{10,}/.test(html);
    });
    expect(leaked).toBe(false);
  });
});
