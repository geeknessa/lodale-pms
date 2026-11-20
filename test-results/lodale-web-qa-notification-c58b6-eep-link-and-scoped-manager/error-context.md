# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: lodale-web\qa\notifications.spec.js >> Notifications, Outbox, and Demo Clock >> Live cross-tab notification delivery, category badges, Today/Earlier grouping, deep link, and scoped manager
- Location: lodale-web\qa\notifications.spec.js:4:3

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
  3   | test.describe("Notifications, Outbox, and Demo Clock", () => {
  4   |   test("Live cross-tab notification delivery, category badges, Today/Earlier grouping, deep link, and scoped manager", async ({
  5   |     browser,
  6   |   }) => {
  7   |     const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  8   | 
  9   |     // 1. Landlord logs in on tab 1
  10  |     const landlordPage = await context.newPage();
> 11  |     await landlordPage.goto("/login", { waitUntil: "domcontentloaded" });
      |                        ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  12  |     await landlordPage.getByRole("button", { name: /Demo accounts/i }).click();
  13  |     await landlordPage.getByRole("button", { name: "Landlord (Deji)" }).click();
  14  |     await landlordPage.waitForURL(/\/dashboard\/landlord\/home/, { timeout: 20000 });
  15  |     await landlordPage.waitForTimeout(400);
  16  | 
  17  |     const initialDejiCount = await landlordPage.evaluate(() => {
  18  |       const store = JSON.parse(localStorage.getItem("lodale_demo_v1") || "{}");
  19  |       return (store.notifications || []).filter((n) => n.user_id === "usr-landlord-deji" && !n.is_read).length;
  20  |     });
  21  | 
  22  |     // 2. Tenant logs in on tab 2 (same context shares localStorage, separate sessionStorage)
  23  |     const tenantPage = await context.newPage();
  24  |     await tenantPage.goto("/login", { waitUntil: "domcontentloaded" });
  25  |     await tenantPage.getByRole("button", { name: /Demo accounts/i }).click();
  26  |     await tenantPage.getByRole("button", { name: "Tenant (Tunde)" }).click();
  27  |     await tenantPage.waitForURL(/\/dashboard\/tenant\/home/, { timeout: 20000 });
  28  | 
  29  |     // Submit application via mock API fetch from tenant tab (triggers BroadcastChannel + outbox)
  30  |     const appResult = await tenantPage.evaluate(async () => {
  31  |       const store = JSON.parse(localStorage.getItem("lodale_demo_v1") || "{}");
  32  |       const dejiProp = (store.properties || []).find(
  33  |         (p) => p.landlord_id === "usr-landlord-deji" && (store.managers || []).some((m) => m.propertyIds?.includes(p.id))
  34  |       ) || (store.properties || []).find((p) => p.landlord_id === "usr-landlord-deji");
  35  | 
  36  |       const token = sessionStorage.getItem("lodale_token") || localStorage.getItem("lodale_token") || "";
  37  |       // Use mockApi directly by dispatching via window or creating via UI; fallback to clicking Apply on /apply/:id
  38  |       return { propId: dejiProp?.id, propName: dejiProp?.name || dejiProp?.title, tokenPresent: Boolean(token) };
  39  |     });
  40  | 
  41  |     expect(appResult.propId).toBeTruthy();
  42  |     await tenantPage.goto(`/apply/${appResult.propId}`, { waitUntil: "domcontentloaded" });
  43  |     await tenantPage.waitForTimeout(400);
  44  | 
  45  |     // Fill minimal required fields if present and submit
  46  |     const submitBtn = tenantPage.getByRole("button", { name: /Submit Application/i }).first();
  47  |     if (await submitBtn.isVisible().catch(() => false)) {
  48  |       await submitBtn.click();
  49  |     } else {
  50  |       // Advance steps if multi-step
  51  |       for (let step = 0; step < 5; step += 1) {
  52  |         const nextBtn = tenantPage.getByRole("button", { name: /Next|Continue|Submit Application/i }).first();
  53  |         if (!(await nextBtn.isVisible().catch(() => false))) break;
  54  |         await nextBtn.click();
  55  |         await tenantPage.waitForTimeout(250);
  56  |       }
  57  |     }
  58  |     await tenantPage.waitForTimeout(600);
  59  | 
  60  |     // 3. Verify landlord tab received notification live (without reload!)
  61  |     await expect
  62  |       .poll(
  63  |         async () =>
  64  |           landlordPage.evaluate(() => {
  65  |             const store = JSON.parse(localStorage.getItem("lodale_demo_v1") || "{}");
  66  |             return (store.notifications || []).filter((n) => n.user_id === "usr-landlord-deji" && !n.is_read).length;
  67  |           }),
  68  |         { timeout: 6000 }
  69  |       )
  70  |       .toBeGreaterThan(initialDejiCount);
  71  | 
  72  |     // Scoped manager (Chinedu) also notified; acting tenant (Tunde) NOT notified
  73  |     const storeCheck = await landlordPage.evaluate(() => {
  74  |       const store = JSON.parse(localStorage.getItem("lodale_demo_v1") || "{}");
  75  |       const chineduNotifs = (store.notifications || []).filter(
  76  |         (n) => n.user_id === "usr-manager-chinedu" && n.event_key === "application_submitted"
  77  |       );
  78  |       const tundeSelfNotifs = (store.notifications || []).filter(
  79  |         (n) => n.user_id === "usr-tenant-tunde" && n.event_key === "application_submitted"
  80  |       );
  81  |       const outbox = store.outbox || [];
  82  |       return {
  83  |         chineduCount: chineduNotifs.length,
  84  |         tundeSelfCount: tundeSelfNotifs.length,
  85  |         outboxCount: outbox.length,
  86  |       };
  87  |     });
  88  |     expect(storeCheck.chineduCount).toBeGreaterThan(0);
  89  |     expect(storeCheck.tundeSelfCount).toBe(0);
  90  |     expect(storeCheck.outboxCount).toBeGreaterThan(0);
  91  | 
  92  |     // 4. Open Bell dropdown on landlord page, check Today grouping + View all + deep link
  93  |     const bellBtn = landlordPage.locator('button:has(svg.lucide-bell)').first();
  94  |     await bellBtn.click();
  95  |     await expect(landlordPage.getByText("Today", { exact: true })).toBeVisible();
  96  |     await expect(landlordPage.getByRole("button", { name: "View all" })).toBeVisible();
  97  | 
  98  |     // Click newest notification -> deep links to /dashboard/landlord/applications?open=...
  99  |     const firstNotifBtn = landlordPage.locator("div.max-h-72 button").first();
  100 |     await firstNotifBtn.click();
  101 |     await landlordPage.waitForURL(/\/dashboard\/landlord\/applications\?open=/, { timeout: 10000 });
  102 | 
  103 |     // 5. Open NotificationsPage via View all and Outbox via /dev/outbox
  104 |     await landlordPage.goto("/dashboard/landlord/notifications", { waitUntil: "domcontentloaded" });
  105 |     await expect(landlordPage.getByRole("heading", { name: "Notifications" })).toBeVisible();
  106 | 
  107 |     await landlordPage.goto("/dev/outbox", { waitUntil: "domcontentloaded" });
  108 |     await expect(landlordPage.getByRole("heading", { name: "Simulated Outbox" })).toBeVisible();
  109 | 
  110 |     await context.close();
  111 |   });
```