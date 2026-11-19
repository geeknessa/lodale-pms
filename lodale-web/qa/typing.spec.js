import { test, expect } from "@playwright/test";

async function loginAs(page, label, urlRegex) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Demo accounts/i }).click();
  await page.getByRole("button", { name: label }).click();
  await page.waitForURL(urlRegex, { timeout: 20000 });
}

async function assertSmoothTyping(page, locator, text = "Chinedu Okeke") {
  await locator.waitFor({ state: "visible", timeout: 10000 });
  await locator.click();
  await locator.pressSequentially(text, { delay: 40 });
  await expect(locator).toBeFocused();
  await expect(locator).toHaveValue(text);
}

test.describe("Focus Retention & Typing Stability", () => {
  test("Add Property Manager modal & Generate Invoice modal keep focus on every keystroke", async ({ page }) => {
    await loginAs(page, "Landlord (Deji)", /\/dashboard\/landlord\/home/);

    await page.goto("/dashboard/landlord/managers", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Add Manager/i }).click();
    await assertSmoothTyping(page, page.locator("#mgr-name"));
    await assertSmoothTyping(page, page.locator("#mgr-email"), "chinedu@lodale.ng");
    await page.getByRole("button", { name: /Close modal/i }).click();

    await page.goto("/dashboard/landlord/finance/receipts", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Generate Invoice/i }).click();
    const noteInput = page.getByPlaceholder(/optional/i).or(page.locator("[role='dialog'] input").first());
    await assertSmoothTyping(page, noteInput.first());
  });

  test("Admin Audit Log filter and Review Document drawer retain focus while typing", async ({ page }) => {
    await page.goto("/lodale-admin-portal", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Demo accounts/i }).click();
    await page.getByRole("button", { name: /Admin/i }).click();
    await page.waitForURL(/\/admin\/overview/, { timeout: 20000 });

    await page.goto("/admin/audit-log", { waitUntil: "domcontentloaded" });
    await assertSmoothTyping(page, page.locator("#aud-act"));

    await page.goto("/admin/users", { waitUntil: "domcontentloaded" });
    const reviewBtn = page.getByRole("button", { name: /Review document/i }).first();
    if (await reviewBtn.isVisible()) {
      await reviewBtn.click();
      await assertSmoothTyping(page, page.locator("#ver-review-reason"));
    }
  });
});

