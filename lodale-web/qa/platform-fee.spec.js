import { test, expect } from "@playwright/test";

async function signInAs(page, { demoLabel, email, password = "Demo@1234", isAdmin = false }) {
  await page.goto(isAdmin ? "/login/admin" : "/login", { waitUntil: "domcontentloaded" });
  const demoToggle = page.getByRole("button", { name: isAdmin ? /Demo Admin Sign In/i : /Demo accounts/i });
  if (await demoToggle.isVisible({ timeout: 2500 }).catch(() => false)) {
    await demoToggle.click();
    if (!isAdmin) {
      await page.getByRole("button", { name: demoLabel }).click();
    }
    return;
  }
  await page.locator("#login-email").fill(email);
  await page.locator("#login-password").fill(password);
  await page.locator("form button[type='submit']").click();
}

test.describe("Lodale 3% Platform Fee & Landlord Disclaimer Gate", () => {
  test("1. Landlord sign-in requires /fee-disclosure, blocks direct URL navigation, persists on refresh, re-prompts on sign-out/sign-in, and does not block managers", async ({
    page,
  }) => {
    await signInAs(page, {
      demoLabel: "Landlord (Deji)",
      email: "demo-landlord@lodale.demo",
    });

    // Must land on /fee-disclosure first
    await page.waitForURL(/\/fee-disclosure/, { timeout: 15000 });
    await expect(page.getByRole("heading", { name: /Before you continue: Lodale fees/i })).toBeVisible();
    await expect(page.getByTestId("fee-disclosure-statement")).toContainText("3% platform fee");
    await expect(page.getByTestId("fee-disclosure-example")).toContainText("₦1,000,000");
    await expect(page.getByTestId("fee-disclosure-example")).toContainText("₦30,000");
    await expect(page.getByTestId("fee-disclosure-example")).toContainText("₦970,000");

    // Typing /dashboard/landlord/home directly in the address bar redirects back to /fee-disclosure
    await page.goto("/dashboard/landlord/home", { waitUntil: "domcontentloaded" });
    await page.waitForURL(/\/fee-disclosure/, { timeout: 10000 });

    // Accept button is disabled until checkbox is ticked
    const acceptBtn = page.getByTestId("fee-disclosure-accept-btn");
    await expect(acceptBtn).toBeDisabled();
    await page.locator("#fee-disclosure-accept-checkbox").click();
    await expect(acceptBtn).toBeEnabled();
    await acceptBtn.click();

    // Routes to landlord dashboard
    await page.waitForURL(/\/dashboard\/landlord\/home/, { timeout: 15000 });

    // Refreshing stays on dashboard (already accepted for this session)
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/dashboard\/landlord\/home/);

    // Verify "Record payment" button does not exist on Invoices & Receipts or Tenants pages
    await page.goto("/dashboard/landlord/finance/receipts", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("all-rent-paid-through-lodale")).toContainText("All rent is paid through Lodale");
    await expect(page.getByRole("button", { name: /Record Payment/i })).toHaveCount(0);

    await page.goto("/dashboard/landlord/tenants", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("tenants-all-rent-through-lodale")).toContainText("All rent is paid through Lodale");
    await expect(page.getByRole("button", { name: /Record payment/i })).toHaveCount(0);

    // Sign out and sign back in -> must show /fee-disclosure again
    await page.goto("/fee-disclosure", { waitUntil: "domcontentloaded" });
    await page.getByTestId("fee-disclosure-signout").click();
    await page.waitForURL(/\/login/, { timeout: 10000 });

    await signInAs(page, {
      demoLabel: "Landlord (Deji)",
      email: "demo-landlord@lodale.demo",
    });
    await page.waitForURL(/\/fee-disclosure/, { timeout: 15000 });

    // Sign out and sign in as Manager -> manager does NOT see /fee-disclosure
    await page.getByTestId("fee-disclosure-signout").click();
    await page.waitForURL(/\/login/, { timeout: 10000 });
    await signInAs(page, {
      demoLabel: "Manager (Chinedu)",
      email: "demo-manager@lodale.demo",
    });
    await page.waitForURL(/\/dashboard\/manager/, { timeout: 15000 });
    expect(page.url()).not.toContain("/fee-disclosure");
  });

  test("2. Tenant pays ₦350,000 invoice -> landlord sees Rent received ₦350,000 / Lodale fee (3%) -₦10,500 / You receive ₦339,500 -> tenant receipt has no fee line -> admin Platform income increases by ₦10,500", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    // 1. Check initial Admin Platform income
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Demo accounts/i }).click();
    await page.getByRole("button", { name: "Admin" }).click();
    await page.waitForURL(/\/admin\/overview/, { timeout: 15000 });

    const beforeLedgerSum = await page.evaluate(() => {
      const store = JSON.parse(window.localStorage.getItem("lodale_demo_v1") || "{}");
      return (store.platformFeeLedger || [])
        .filter((r) => r.status === "earned")
        .reduce((s, r) => s + Number(r.fee || Number(r.fee_kobo || 0) / 100), 0);
    });

    // 2. Sign in as Tenant Babajide and pay the ₦350,000 invoice
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Demo accounts/i }).click();
    await page.getByRole("button", { name: "Tenant (Babajide)" }).click();
    await page.waitForURL(/\/dashboard\/tenant\/home/, { timeout: 15000 });

    await page.goto("/dashboard/tenant/receipts", { waitUntil: "domcontentloaded" });
    const payBtn = page
      .locator("tbody")
      .getByRole("button", { name: /Pay securely through Lodale/i })
      .first();
    await expect(payBtn).toBeVisible();
    await payBtn.click();

    await page.getByRole("button", { name: /Continue/i }).click();
    await page.getByRole("button", { name: /Pay securely through Lodale/i }).last().click();
    await page.getByRole("button", { name: /Done/i }).click();

    // Switch to Paid tab and open the tenant receipt drawer -> shows "Paid securely through Lodale" and NO fee breakdown
    await page.getByRole("tab", { name: /Paid/i }).click();
    await page.getByRole("button", { name: /View Receipt/i }).first().click();
    const drawer = page.getByTestId("receipt-detail-drawer");
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText("Paid securely through Lodale");
    await expect(page.getByTestId("landlord-fee-breakdown")).toHaveCount(0);

    // 3. Verify ledger increased by exactly ₦10,500 (3% of ₦350,000)
    const afterLedgerSum = await page.evaluate(() => {
      const store = JSON.parse(window.localStorage.getItem("lodale_demo_v1") || "{}");
      return (store.platformFeeLedger || [])
        .filter((r) => r.status === "earned")
        .reduce((s, r) => s + Number(r.fee || Number(r.fee_kobo || 0) / 100), 0);
    });
    expect(afterLedgerSum - beforeLedgerSum).toBe(10500);

    // 4. Sign in as Landlord Deji, accept disclosure, and inspect the receipt breakdown
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Demo accounts/i }).click();
    await page.getByRole("button", { name: "Landlord (Deji)" }).click();
    await page.waitForURL(/\/fee-disclosure/, { timeout: 15000 });
    await page.locator("#fee-disclosure-accept-checkbox").click();
    await page.getByTestId("fee-disclosure-accept-btn").click();
    await page.waitForURL(/\/dashboard\/landlord\/home/, { timeout: 15000 });

    await page.goto("/dashboard/landlord/finance/receipts", { waitUntil: "domcontentloaded" });
    await page.getByRole("tab", { name: /Receipts/i }).click();
    await page.getByRole("button", { name: /View QR/i }).first().click();

    const breakdown = page.getByTestId("landlord-fee-breakdown");
    await expect(breakdown).toBeVisible();
    await expect(breakdown).toContainText("Rent received");
    await expect(breakdown).toContainText("₦350,000");
    await expect(breakdown).toContainText("Lodale fee (3%)");
    await expect(breakdown).toContainText("-₦10,500");
    await expect(breakdown).toContainText("You receive");
    await expect(breakdown).toContainText("₦339,500");

    await context.close();
  });
});
