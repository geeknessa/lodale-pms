# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: lodale-web\qa\platform-fee.spec.js >> Lodale 3% Platform Fee & Landlord Disclaimer Gate >> 2. Tenant pays ₦350,000 invoice -> landlord sees Rent received ₦350,000 / Lodale fee (3%) -₦10,500 / You receive ₦339,500 -> tenant receipt has no fee line -> admin Platform income increases by ₦10,500
- Location: lodale-web\qa\platform-fee.spec.js:84:3

# Error details

```
Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
Call log:
  - navigating to "/login", waiting until "domcontentloaded"

```

# Test source

```ts
  1   | import { test, expect } from "@playwright/test";
  2   | 
  3   | async function signInAs(page, { demoLabel, email, password = "Demo@1234", isAdmin = false }) {
  4   |   await page.goto(isAdmin ? "/login/admin" : "/login", { waitUntil: "domcontentloaded" });
  5   |   const demoToggle = page.getByRole("button", { name: isAdmin ? /Demo Admin Sign In/i : /Demo accounts/i });
  6   |   if (await demoToggle.isVisible({ timeout: 2500 }).catch(() => false)) {
  7   |     await demoToggle.click();
  8   |     if (!isAdmin) {
  9   |       await page.getByRole("button", { name: demoLabel }).click();
  10  |     }
  11  |     return;
  12  |   }
  13  |   await page.locator("#login-email").fill(email);
  14  |   await page.locator("#login-password").fill(password);
  15  |   await page.locator("form button[type='submit']").click();
  16  | }
  17  | 
  18  | test.describe("Lodale 3% Platform Fee & Landlord Disclaimer Gate", () => {
  19  |   test("1. Landlord sign-in requires /fee-disclosure, blocks direct URL navigation, persists on refresh, re-prompts on sign-out/sign-in, and does not block managers", async ({
  20  |     page,
  21  |   }) => {
  22  |     await signInAs(page, {
  23  |       demoLabel: "Landlord (Deji)",
  24  |       email: "demo-landlord@lodale.demo",
  25  |     });
  26  | 
  27  |     // Must land on /fee-disclosure first
  28  |     await page.waitForURL(/\/fee-disclosure/, { timeout: 15000 });
  29  |     await expect(page.getByRole("heading", { name: /Before you continue: Lodale fees/i })).toBeVisible();
  30  |     await expect(page.getByTestId("fee-disclosure-statement")).toContainText("3% platform fee");
  31  |     await expect(page.getByTestId("fee-disclosure-example")).toContainText("₦1,000,000");
  32  |     await expect(page.getByTestId("fee-disclosure-example")).toContainText("₦30,000");
  33  |     await expect(page.getByTestId("fee-disclosure-example")).toContainText("₦970,000");
  34  | 
  35  |     // Typing /dashboard/landlord/home directly in the address bar redirects back to /fee-disclosure
  36  |     await page.goto("/dashboard/landlord/home", { waitUntil: "domcontentloaded" });
  37  |     await page.waitForURL(/\/fee-disclosure/, { timeout: 10000 });
  38  | 
  39  |     // Accept button is disabled until checkbox is ticked
  40  |     const acceptBtn = page.getByTestId("fee-disclosure-accept-btn");
  41  |     await expect(acceptBtn).toBeDisabled();
  42  |     await page.locator("#fee-disclosure-accept-checkbox").click();
  43  |     await expect(acceptBtn).toBeEnabled();
  44  |     await acceptBtn.click();
  45  | 
  46  |     // Routes to landlord dashboard
  47  |     await page.waitForURL(/\/dashboard\/landlord\/home/, { timeout: 15000 });
  48  | 
  49  |     // Refreshing stays on dashboard (already accepted for this session)
  50  |     await page.reload({ waitUntil: "domcontentloaded" });
  51  |     await expect(page).toHaveURL(/\/dashboard\/landlord\/home/);
  52  | 
  53  |     // Verify "Record payment" button does not exist on Invoices & Receipts or Tenants pages
  54  |     await page.goto("/dashboard/landlord/finance/receipts", { waitUntil: "domcontentloaded" });
  55  |     await expect(page.getByTestId("all-rent-paid-through-lodale")).toContainText("All rent is paid through Lodale");
  56  |     await expect(page.getByRole("button", { name: /Record Payment/i })).toHaveCount(0);
  57  | 
  58  |     await page.goto("/dashboard/landlord/tenants", { waitUntil: "domcontentloaded" });
  59  |     await expect(page.getByTestId("tenants-all-rent-through-lodale")).toContainText("All rent is paid through Lodale");
  60  |     await expect(page.getByRole("button", { name: /Record payment/i })).toHaveCount(0);
  61  | 
  62  |     // Sign out and sign back in -> must show /fee-disclosure again
  63  |     await page.goto("/fee-disclosure", { waitUntil: "domcontentloaded" });
  64  |     await page.getByTestId("fee-disclosure-signout").click();
  65  |     await page.waitForURL(/\/login/, { timeout: 10000 });
  66  | 
  67  |     await signInAs(page, {
  68  |       demoLabel: "Landlord (Deji)",
  69  |       email: "demo-landlord@lodale.demo",
  70  |     });
  71  |     await page.waitForURL(/\/fee-disclosure/, { timeout: 15000 });
  72  | 
  73  |     // Sign out and sign in as Manager -> manager does NOT see /fee-disclosure
  74  |     await page.getByTestId("fee-disclosure-signout").click();
  75  |     await page.waitForURL(/\/login/, { timeout: 10000 });
  76  |     await signInAs(page, {
  77  |       demoLabel: "Manager (Chinedu)",
  78  |       email: "demo-manager@lodale.demo",
  79  |     });
  80  |     await page.waitForURL(/\/dashboard\/manager/, { timeout: 15000 });
  81  |     expect(page.url()).not.toContain("/fee-disclosure");
  82  |   });
  83  | 
  84  |   test("2. Tenant pays ₦350,000 invoice -> landlord sees Rent received ₦350,000 / Lodale fee (3%) -₦10,500 / You receive ₦339,500 -> tenant receipt has no fee line -> admin Platform income increases by ₦10,500", async ({
  85  |     browser,
  86  |   }) => {
  87  |     const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  88  |     const page = await context.newPage();
  89  | 
  90  |     // 1. Check initial Admin Platform income
> 91  |     await page.goto("/login", { waitUntil: "domcontentloaded" });
      |                ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  92  |     await page.getByRole("button", { name: /Demo accounts/i }).click();
  93  |     await page.getByRole("button", { name: "Admin" }).click();
  94  |     await page.waitForURL(/\/admin\/overview/, { timeout: 15000 });
  95  | 
  96  |     const beforeLedgerSum = await page.evaluate(() => {
  97  |       const store = JSON.parse(window.localStorage.getItem("lodale_demo_v1") || "{}");
  98  |       return (store.platformFeeLedger || [])
  99  |         .filter((r) => r.status === "earned")
  100 |         .reduce((s, r) => s + Number(r.fee || Number(r.fee_kobo || 0) / 100), 0);
  101 |     });
  102 | 
  103 |     // 2. Sign in as Tenant Babajide and pay the ₦350,000 invoice
  104 |     await page.goto("/login", { waitUntil: "domcontentloaded" });
  105 |     await page.getByRole("button", { name: /Demo accounts/i }).click();
  106 |     await page.getByRole("button", { name: "Tenant (Babajide)" }).click();
  107 |     await page.waitForURL(/\/dashboard\/tenant\/home/, { timeout: 15000 });
  108 | 
  109 |     await page.goto("/dashboard/tenant/receipts", { waitUntil: "domcontentloaded" });
  110 |     const payBtn = page.getByRole("button", { name: /Pay securely through Lodale/i }).first();
  111 |     await expect(payBtn).toBeVisible();
  112 |     await payBtn.click();
  113 | 
  114 |     await page.getByRole("button", { name: /Continue/i }).click();
  115 |     await page.getByRole("button", { name: /Pay securely through Lodale/i }).last().click();
  116 |     await page.getByRole("button", { name: /Done/i }).click();
  117 | 
  118 |     // Switch to Paid tab and open the tenant receipt drawer -> shows "Paid securely through Lodale" and NO fee breakdown
  119 |     await page.getByRole("tab", { name: /Paid/i }).click();
  120 |     await page.getByRole("button", { name: /View Receipt/i }).first().click();
  121 |     const drawer = page.getByTestId("receipt-detail-drawer");
  122 |     await expect(drawer).toBeVisible();
  123 |     await expect(drawer).toContainText("Paid securely through Lodale");
  124 |     await expect(page.getByTestId("landlord-fee-breakdown")).toHaveCount(0);
  125 | 
  126 |     // 3. Verify ledger increased by exactly ₦10,500 (3% of ₦350,000)
  127 |     const afterLedgerSum = await page.evaluate(() => {
  128 |       const store = JSON.parse(window.localStorage.getItem("lodale_demo_v1") || "{}");
  129 |       return (store.platformFeeLedger || [])
  130 |         .filter((r) => r.status === "earned")
  131 |         .reduce((s, r) => s + Number(r.fee || Number(r.fee_kobo || 0) / 100), 0);
  132 |     });
  133 |     expect(afterLedgerSum - beforeLedgerSum).toBe(10500);
  134 | 
  135 |     // 4. Sign in as Landlord Deji, accept disclosure, and inspect the receipt breakdown
  136 |     await page.goto("/login", { waitUntil: "domcontentloaded" });
  137 |     await page.getByRole("button", { name: /Demo accounts/i }).click();
  138 |     await page.getByRole("button", { name: "Landlord (Deji)" }).click();
  139 |     await page.waitForURL(/\/fee-disclosure/, { timeout: 15000 });
  140 |     await page.locator("#fee-disclosure-accept-checkbox").click();
  141 |     await page.getByTestId("fee-disclosure-accept-btn").click();
  142 |     await page.waitForURL(/\/dashboard\/landlord\/home/, { timeout: 15000 });
  143 | 
  144 |     await page.goto("/dashboard/landlord/finance/receipts", { waitUntil: "domcontentloaded" });
  145 |     await page.getByRole("tab", { name: /Receipts/i }).click();
  146 |     await page.getByRole("button", { name: /View QR/i }).first().click();
  147 | 
  148 |     const breakdown = page.getByTestId("landlord-fee-breakdown");
  149 |     await expect(breakdown).toBeVisible();
  150 |     await expect(breakdown).toContainText("Rent received");
  151 |     await expect(breakdown).toContainText("₦350,000");
  152 |     await expect(breakdown).toContainText("Lodale fee (3%)");
  153 |     await expect(breakdown).toContainText("-₦10,500");
  154 |     await expect(breakdown).toContainText("You receive");
  155 |     await expect(breakdown).toContainText("₦339,500");
  156 | 
  157 |     await context.close();
  158 |   });
  159 | });
  160 | 
```