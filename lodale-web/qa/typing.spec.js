import { test, expect } from "@playwright/test";

const LIVE_CREDS = {
  landlord: { url: "/login", email: "demo-landlord@lodale.demo", password: "Demo@1234" },
  admin: { url: "/login/admin", email: "demo-admin@lodale.demo", password: "Demo@1234" },
  tenant: { url: "/login", email: "demo-tenant-babajide@lodale.demo", password: "Demo@1234" },
};

async function loginAs(page, role, demoLabel, urlRegex) {
  const creds = LIVE_CREDS[role];
  await page.goto(creds.url, { waitUntil: "domcontentloaded" });
  const demoBtn = page.getByRole("button", { name: /Demo accounts/i });
  if (await demoBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
    await demoBtn.click();
    await page.getByRole("button", { name: demoLabel }).click();
  } else {
    await page.locator("#login-email").fill(creds.email);
    await page.locator("#login-password").fill(creds.password);
    await page.locator("form button[type='submit']").click();
  }
  if (role === "landlord") {
    await page.waitForURL(/\/(fee-disclosure|dashboard\/landlord\/home)/, { timeout: 20000 });
    if (page.url().includes("/fee-disclosure")) {
      const cb = page.locator("#fee-disclosure-accept-checkbox");
      await cb.waitFor({ state: "visible", timeout: 10000 });
      await cb.click();
      await page.getByTestId("fee-disclosure-accept-btn").click();
    }
  }
  await page.waitForURL(urlRegex, { timeout: 20000 });
}

async function assertSmoothTyping(page, locator, text = "Chinedu Okeke") {
  await locator.waitFor({ state: "visible", timeout: 10000 });
  await locator.click();
  await locator.fill("");
  await locator.pressSequentially(text, { delay: 40 });
  await expect(locator).toBeFocused();
  await expect(locator).toHaveValue(text);
}

test.describe("Focus Retention & Typing Stability", () => {
  test("Add Property Manager modal & Generate Invoice modal keep focus on every keystroke", async ({ page }) => {
    await loginAs(page, "landlord", "Landlord (Deji)", /\/dashboard\/landlord\/home/);

    await page.goto("/dashboard/landlord/managers", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Add Manager/i }).click();
    await assertSmoothTyping(page, page.locator("#mgr-name"));
    await assertSmoothTyping(page, page.locator("#mgr-email"), "chinedu@lodale.ng");
    await page.getByRole("button", { name: /Close modal/i }).click();

    await page.goto("/dashboard/landlord/finance/receipts", { waitUntil: "domcontentloaded" });
    await page.getByRole("main").getByRole("button", { name: /Generate Invoice/i }).click();
    const noteInput = page.locator("[role='dialog'] input:not([type='date']):not([type='number'])").first();
    await assertSmoothTyping(page, noteInput);
  });

  test("Admin Audit Log filter and Review Document drawer retain focus while typing", async ({ page }) => {
    await loginAs(page, "admin", /Admin/i, /\/admin\/overview/);

    await page.goto("/admin/audit-log", { waitUntil: "domcontentloaded" });
    await assertSmoothTyping(page, page.locator("#aud-act"));

    await page.goto("/admin/users", { waitUntil: "domcontentloaded" });
    const reviewBtn = page.getByRole("button", { name: /Review document/i }).first();
    if (await reviewBtn.isVisible()) {
      await reviewBtn.click();
      await assertSmoothTyping(page, page.locator("#ver-review-reason"));
    }
  });

  test("Tenant Maintenance modal retains focus while typing", async ({ page }) => {
    await loginAs(page, "tenant", "Tenant (Babajide)", /\/dashboard\/tenant\/home/);

    await page.goto("/dashboard/tenant/maintenance", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /New Request|Report Issue/i }).first().click();
    const titleInput = page.locator("[role='dialog'] input[type='text'], [role='dialog'] input:not([type])").first();
    await assertSmoothTyping(page, titleInput, "Kitchen tap leaking steadily");
  });
});

