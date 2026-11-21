# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: lodale-web\qa\typing.spec.js >> Focus Retention & Typing Stability >> Add Property Manager modal & Generate Invoice modal keep focus on every keystroke
- Location: lodale-web\qa\typing.spec.js:29:3

# Error details

```
Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
Call log:
  - navigating to "/login", waiting until "domcontentloaded"

```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | 
  3  | async function loginAs(page, label, urlRegex) {
> 4  |   await page.goto("/login", { waitUntil: "domcontentloaded" });
     |              ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  5  |   await page.getByRole("button", { name: /Demo accounts/i }).click();
  6  |   await page.getByRole("button", { name: label }).click();
  7  |   if (String(label).includes("Landlord")) {
  8  |     await page.waitForURL(/\/(fee-disclosure|dashboard\/landlord\/home)/, { timeout: 20000 });
  9  |     if (page.url().includes("/fee-disclosure")) {
  10 |       const cb = page.locator("#fee-disclosure-accept-checkbox");
  11 |       await cb.waitFor({ state: "visible", timeout: 10000 });
  12 |       await cb.click();
  13 |       await page.getByTestId("fee-disclosure-accept-btn").click();
  14 |     }
  15 |   }
  16 |   await page.waitForURL(urlRegex, { timeout: 20000 });
  17 | }
  18 | 
  19 | async function assertSmoothTyping(page, locator, text = "Chinedu Okeke") {
  20 |   await locator.waitFor({ state: "visible", timeout: 10000 });
  21 |   await locator.click();
  22 |   await locator.fill("");
  23 |   await locator.pressSequentially(text, { delay: 40 });
  24 |   await expect(locator).toBeFocused();
  25 |   await expect(locator).toHaveValue(text);
  26 | }
  27 | 
  28 | test.describe("Focus Retention & Typing Stability", () => {
  29 |   test("Add Property Manager modal & Generate Invoice modal keep focus on every keystroke", async ({ page }) => {
  30 |     await loginAs(page, "Landlord (Deji)", /\/dashboard\/landlord\/home/);
  31 | 
  32 |     await page.goto("/dashboard/landlord/managers", { waitUntil: "domcontentloaded" });
  33 |     await page.getByRole("button", { name: /Add Manager/i }).click();
  34 |     await assertSmoothTyping(page, page.locator("#mgr-name"));
  35 |     await assertSmoothTyping(page, page.locator("#mgr-email"), "chinedu@lodale.ng");
  36 |     await page.getByRole("button", { name: /Close modal/i }).click();
  37 | 
  38 |     await page.goto("/dashboard/landlord/finance/receipts", { waitUntil: "domcontentloaded" });
  39 |     await page.getByRole("main").getByRole("button", { name: /Generate Invoice/i }).click();
  40 |     const noteInput = page.locator("[role='dialog'] input:not([type='date']):not([type='number'])").first();
  41 |     await assertSmoothTyping(page, noteInput);
  42 |   });
  43 | 
  44 |   test("Admin Audit Log filter and Review Document drawer retain focus while typing", async ({ page }) => {
  45 |     await loginAs(page, /Admin/i, /\/admin\/overview/);
  46 | 
  47 |     await page.goto("/admin/audit-log", { waitUntil: "domcontentloaded" });
  48 |     await assertSmoothTyping(page, page.locator("#aud-act"));
  49 | 
  50 |     await page.goto("/admin/users", { waitUntil: "domcontentloaded" });
  51 |     const reviewBtn = page.getByRole("button", { name: /Review document/i }).first();
  52 |     if (await reviewBtn.isVisible()) {
  53 |       await reviewBtn.click();
  54 |       await assertSmoothTyping(page, page.locator("#ver-review-reason"));
  55 |     }
  56 |   });
  57 | });
  58 | 
  59 | 
```