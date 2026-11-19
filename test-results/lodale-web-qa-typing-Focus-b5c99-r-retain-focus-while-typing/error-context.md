# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: lodale-web\qa\typing.spec.js >> Focus Retention & Typing Stability >> Admin Audit Log filter and Review Document drawer retain focus while typing
- Location: lodale-web\qa\typing.spec.js:34:3

# Error details

```
Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
Call log:
  - navigating to "/lodale-admin-portal", waiting until "domcontentloaded"

```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | 
  3  | async function loginAs(page, label, urlRegex) {
  4  |   await page.goto("/login", { waitUntil: "domcontentloaded" });
  5  |   await page.getByRole("button", { name: /Demo accounts/i }).click();
  6  |   await page.getByRole("button", { name: label }).click();
  7  |   await page.waitForURL(urlRegex, { timeout: 20000 });
  8  | }
  9  | 
  10 | async function assertSmoothTyping(page, locator, text = "Chinedu Okeke") {
  11 |   await locator.waitFor({ state: "visible", timeout: 10000 });
  12 |   await locator.click();
  13 |   await locator.pressSequentially(text, { delay: 40 });
  14 |   await expect(locator).toBeFocused();
  15 |   await expect(locator).toHaveValue(text);
  16 | }
  17 | 
  18 | test.describe("Focus Retention & Typing Stability", () => {
  19 |   test("Add Property Manager modal & Generate Invoice modal keep focus on every keystroke", async ({ page }) => {
  20 |     await loginAs(page, "Landlord (Deji)", /\/dashboard\/landlord\/home/);
  21 | 
  22 |     await page.goto("/dashboard/landlord/managers", { waitUntil: "domcontentloaded" });
  23 |     await page.getByRole("button", { name: /Add Manager/i }).click();
  24 |     await assertSmoothTyping(page, page.locator("#mgr-name"));
  25 |     await assertSmoothTyping(page, page.locator("#mgr-email"), "chinedu@lodale.ng");
  26 |     await page.getByRole("button", { name: /Close modal/i }).click();
  27 | 
  28 |     await page.goto("/dashboard/landlord/finance/receipts", { waitUntil: "domcontentloaded" });
  29 |     await page.getByRole("button", { name: /Generate Invoice/i }).click();
  30 |     const noteInput = page.getByPlaceholder(/optional/i).or(page.locator("[role='dialog'] input").first());
  31 |     await assertSmoothTyping(page, noteInput.first());
  32 |   });
  33 | 
  34 |   test("Admin Audit Log filter and Review Document drawer retain focus while typing", async ({ page }) => {
> 35 |     await page.goto("/lodale-admin-portal", { waitUntil: "domcontentloaded" });
     |                ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  36 |     await page.getByRole("button", { name: /Demo accounts/i }).click();
  37 |     await page.getByRole("button", { name: /Admin/i }).click();
  38 |     await page.waitForURL(/\/admin\/overview/, { timeout: 20000 });
  39 | 
  40 |     await page.goto("/admin/audit-log", { waitUntil: "domcontentloaded" });
  41 |     await assertSmoothTyping(page, page.locator("#aud-act"));
  42 | 
  43 |     await page.goto("/admin/users", { waitUntil: "domcontentloaded" });
  44 |     const reviewBtn = page.getByRole("button", { name: /Review document/i }).first();
  45 |     if (await reviewBtn.isVisible()) {
  46 |       await reviewBtn.click();
  47 |       await assertSmoothTyping(page, page.locator("#ver-review-reason"));
  48 |     }
  49 |   });
  50 | });
  51 | 
```