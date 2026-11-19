# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: typing.spec.js >> Focus Retention & Typing Stability >> Add Property Manager modal & Generate Invoice modal keep focus on every keystroke
- Location: qa\typing.spec.js:19:3

# Error details

```
Error: locator.click: Error: strict mode violation: getByRole('button', { name: /Generate Invoice/i }) resolved to 2 elements:
    1) <button type="button" class="inline-flex items-center justify-center font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--lodale-bg)] disabled:opacity-50 disabled:pointer-events-none cursor-pointer select-none bg-[var(--lodale-primary)] text-white dark:text-[#07130D] hover:bg-[var(--lodale-primary-hover)] shadow-sm h-8 px-3 text-xs rounded-[10px] gap-1.5 hidden md:…>…</button> aka getByRole('banner').getByRole('button', { name: 'Generate Invoice' })
    2) <button type="button" class="inline-flex items-center justify-center font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--lodale-bg)] disabled:opacity-50 disabled:pointer-events-none cursor-pointer select-none bg-[var(--lodale-primary)] text-white dark:text-[#07130D] hover:bg-[var(--lodale-primary-hover)] shadow-sm h-10 px-4 text-sm rounded-[12px] gap-2 ">…</button> aka getByRole('main').getByRole('button', { name: 'Generate Invoice' })

Call log:
  - waiting for getByRole('button', { name: /Generate Invoice/i })

```

# Page snapshot

```yaml
- generic [ref=f2e3]:
  - complementary [ref=f2e4]:
    - generic [ref=f2e5]:
      - generic [ref=f2e6]:
        - generic [ref=f2e7]:
          - generic [ref=f2e8]: Lodale
          - button "Collapse sidebar" [ref=f2e22] [cursor=pointer]
        - navigation "Sidebar Navigation" [ref=f2e25]:
          - link "Dashboard Home" [ref=f2e26] [cursor=pointer]:
            - /url: /dashboard/landlord/home
          - link "Properties" [ref=f2e34] [cursor=pointer]:
            - /url: /dashboard/landlord/properties
          - link "Tenants" [ref=f2e41] [cursor=pointer]:
            - /url: /dashboard/landlord/tenants
          - link "Applications" [ref=f2e49] [cursor=pointer]:
            - /url: /dashboard/landlord/applications
          - link "Maintenance" [ref=f2e55] [cursor=pointer]:
            - /url: /dashboard/landlord/maintenance
          - generic [ref=f2e60]:
            - button "Finance" [expanded] [ref=f2e61] [cursor=pointer]
            - generic [ref=f2e69]:
              - link "Performance Overview" [ref=f2e70] [cursor=pointer]:
                - /url: /dashboard/landlord/finance/overview
              - link "Receipts" [ref=f2e74] [cursor=pointer]:
                - /url: /dashboard/landlord/finance/receipts
          - link "Documents" [ref=f2e79] [cursor=pointer]:
            - /url: /dashboard/landlord/documents
          - link "Managers" [ref=f2e84] [cursor=pointer]:
            - /url: /dashboard/landlord/managers
          - link "Chat" [ref=f2e91] [cursor=pointer]:
            - /url: /dashboard/landlord/chat
          - link "Settings" [ref=f2e96] [cursor=pointer]:
            - /url: /dashboard/landlord/settings
          - link "Profile" [ref=f2e102] [cursor=pointer]:
            - /url: /dashboard/landlord/profile
      - generic [ref=f2e108]:
        - button "Sign Out" [ref=f2e109] [cursor=pointer]
        - paragraph [ref=f2e114]: Demo data
  - generic [ref=f2e115]:
    - banner [ref=f2e116]:
      - generic [ref=f2e117]:
        - generic [ref=f2e118]: Thu, 19 Nov
        - button "Take a Tour" [ref=f2e119] [cursor=pointer]
        - button "Generate Invoice" [ref=f2e124] [cursor=pointer]
        - button "Notifications" [ref=f2e128] [cursor=pointer]
        - button "Messages" [ref=f2e132] [cursor=pointer]
        - button "Switch to dark mode" [ref=f2e136] [cursor=pointer]
        - button "Account menu" [ref=f2e140] [cursor=pointer]:
          - generic [ref=f2e141]: D
    - main [ref=f2e143]:
      - generic [ref=f2e144]:
        - generic [ref=f2e145]:
          - generic [ref=f2e146]:
            - heading "Invoices & Receipts" [level=1] [ref=f2e147]
            - paragraph [ref=f2e148]: Issue invoices, record full or partial payments, and verify sequential QR receipts.
          - generic [ref=f2e150]:
            - button "Export CSV" [ref=f2e151] [cursor=pointer]
            - button "Generate Invoice" [ref=f2e155] [cursor=pointer]
        - tablist [ref=f2e158]:
          - tab "Invoices 0" [selected] [ref=f2e159] [cursor=pointer]:
            - generic [ref=f2e160]: Invoices
            - generic [ref=f2e161]: "0"
          - tab "Receipts 0" [ref=f2e162] [cursor=pointer]:
            - generic [ref=f2e163]: Receipts
            - generic [ref=f2e164]: "0"
        - generic [ref=f2e166]:
          - searchbox "Search tenant, property, or ref..." [ref=f2e170]
          - generic [ref=f2e171]:
            - generic [ref=f2e173]:
              - generic [ref=f2e174]: Property
              - combobox "Property" [ref=f2e175] [cursor=pointer]:
                - option "All Properties" [selected]
            - generic [ref=f2e177]:
              - generic [ref=f2e178]: Status
              - combobox "Status" [ref=f2e179] [cursor=pointer]:
                - option "All Statuses" [selected]
                - option "Draft"
                - option "Sent"
                - option "Paid"
                - option "Part-paid"
                - option "Overdue"
                - option "Void"
            - generic [ref=f2e181]:
              - generic [ref=f2e182]: Date range
              - button "Any dates" [ref=f2e183] [cursor=pointer]
            - button "More" [ref=f2e189] [cursor=pointer]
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
> 29 |     await page.getByRole("button", { name: /Generate Invoice/i }).click();
     |                                                                   ^ Error: locator.click: Error: strict mode violation: getByRole('button', { name: /Generate Invoice/i }) resolved to 2 elements:
  30 |     const noteInput = page.getByPlaceholder(/optional/i).or(page.locator("[role='dialog'] input").first());
  31 |     await assertSmoothTyping(page, noteInput.first());
  32 |   });
  33 | 
  34 |   test("Admin Audit Log filter and Review Document drawer retain focus while typing", async ({ page }) => {
  35 |     await page.goto("/lodale-admin-portal", { waitUntil: "domcontentloaded" });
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
  52 | 
```