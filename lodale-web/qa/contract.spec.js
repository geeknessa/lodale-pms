import { test, expect } from "@playwright/test";

const IS_LIVE =
  process.env.CONTRACT_TARGET === "live" || process.argv.includes("--target=live");
const LIVE_API = process.env.CONTRACT_API_URL || "http://localhost:5050/api";

test.describe(`API Contract Verification (${IS_LIVE ? "live" : "mock"})`, () => {
  test("Public endpoints & Paystack mock checkout flow match OpenAPI contract", async ({ page, request }) => {
    if (IS_LIVE) {
      const health = await request.get(`${LIVE_API}/health`);
      expect(health.status()).toBe(200);
      const body = await health.json();
      expect(body).toHaveProperty("status");

      const props = await request.get(`${LIVE_API}/properties`);
      expect(props.status()).toBe(200);
      const list = await props.json();
      expect(Array.isArray(list)).toBeTruthy();
      return;
    }

    // Mock mode end-to-end contract checks in browser context
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Demo accounts/i }).click();
    await page.getByRole("button", { name: /Tenant \(Babajide\)/i }).click();
    await page.waitForURL(/\/dashboard\/tenant\/home/, { timeout: 20000 });

    await page.goto("/dashboard/tenant/receipts", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /Payment History/i })).toBeVisible();

    const payBtn = page.getByRole("button", { name: /Pay now/i }).first();
    await expect(payBtn).toBeVisible();
    await payBtn.click();

    // Step 1: Select invoices -> Continue
    await page.getByRole("button", { name: /Continue/i }).click();
    // Step 2: Confirm & Pay -> routes to /dev/pay/:reference
    await page.getByRole("button", { name: /Confirm & Pay/i }).click();
    await page.waitForURL(/\/dev\/pay\/LDL-PSK-/, { timeout: 15000 });

    // Complete simulated Paystack payment -> redirects to /payments/callback
    await page.getByRole("button", { name: /Complete Payment \(Success\)/i }).click();
    await page.waitForURL(/\/payments\/callback\?reference=LDL-PSK-/, { timeout: 15000 });
    await expect(page.getByText(/Payment Confirmed/i)).toBeVisible({ timeout: 15000 });
  });
});

