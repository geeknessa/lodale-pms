# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: lodale-web\qa\dataIntegrity.spec.js >> Demo Data Consistency & Integrity >> Demo store referential integrity, derived balances, and manager scoping
- Location: lodale-web\qa\dataIntegrity.spec.js:4:3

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
  3   | test.describe("Demo Data Consistency & Integrity", () => {
  4   |   test("Demo store referential integrity, derived balances, and manager scoping", async ({ page }) => {
> 5   |     await page.goto("/login", { waitUntil: "domcontentloaded" });
      |                ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  6   |     await page.getByRole("button", { name: /Demo accounts/i }).click();
  7   |     await page.getByRole("button", { name: "Landlord (Deji)" }).click();
  8   |     await page.waitForURL(/\/(fee-disclosure|dashboard\/landlord\/home)/, { timeout: 20000 });
  9   |     if (page.url().includes("/fee-disclosure")) {
  10  |       await page.locator("#fee-disclosure-accept-checkbox").click();
  11  |       await page.getByTestId("fee-disclosure-accept-btn").click();
  12  |     }
  13  |     await page.waitForURL(/\/dashboard\/landlord\/home/, { timeout: 20000 });
  14  | 
  15  |     const report = await page.evaluate(() => {
  16  |       const store = JSON.parse(window.localStorage.getItem("lodale_demo_v1") || "{}");
  17  |       const userIds = new Set((store.users || []).map((u) => u.id));
  18  |       const propIds = new Set((store.properties || []).map((p) => p.id));
  19  |       const invById = new Map((store.invoices || []).map((i) => [i.id, i]));
  20  |       const issues = [];
  21  | 
  22  |       for (const inv of store.invoices || []) {
  23  |         if (!userIds.has(inv.tenant_id)) issues.push(`Invoice ${inv.id} missing tenant ${inv.tenant_id}`);
  24  |         if (!userIds.has(inv.landlord_id)) issues.push(`Invoice ${inv.id} missing landlord ${inv.landlord_id}`);
  25  |         if (!propIds.has(inv.property_id)) issues.push(`Invoice ${inv.id} missing property ${inv.property_id}`);
  26  |       }
  27  | 
  28  |       for (const rcp of store.receipts || []) {
  29  |         const inv = invById.get(rcp.invoice_id);
  30  |         if (!inv) {
  31  |           issues.push(`Receipt ${rcp.id} missing invoice ${rcp.invoice_id}`);
  32  |         } else {
  33  |           if (Number(inv.paid_amount) <= 0) issues.push(`Receipt ${rcp.id} points to unpaid invoice ${inv.id}`);
  34  |           if (Number(rcp.amount) !== Number(inv.paid_amount)) {
  35  |             issues.push(`Receipt ${rcp.id} amount ${rcp.amount} != paid ${inv.paid_amount}`);
  36  |           }
  37  |         }
  38  |       }
  39  | 
  40  |       for (const lease of store.leases || []) {
  41  |         if (!userIds.has(lease.tenant_id)) issues.push(`Lease ${lease.id} missing tenant ${lease.tenant_id}`);
  42  |         if (!propIds.has(lease.property_id)) issues.push(`Lease ${lease.id} missing property ${lease.property_id}`);
  43  |       }
  44  | 
  45  |       for (const app of store.applications || []) {
  46  |         if (!userIds.has(app.tenant_id)) issues.push(`Application ${app.id} missing tenant ${app.tenant_id}`);
  47  |         if (!propIds.has(app.property_id)) issues.push(`Application ${app.id} missing property ${app.property_id}`);
  48  |       }
  49  | 
  50  |       for (const m of store.maintenance || []) {
  51  |         if (!userIds.has(m.tenant_id)) issues.push(`Maintenance ${m.id} missing tenant ${m.tenant_id}`);
  52  |         if (!propIds.has(m.property_id)) issues.push(`Maintenance ${m.id} missing property ${m.property_id}`);
  53  |       }
  54  | 
  55  |       for (const n of store.notifications || []) {
  56  |         const uid = n.user_id || n.recipientId;
  57  |         if (!userIds.has(uid)) issues.push(`Notification ${n.id} missing recipient ${uid}`);
  58  |       }
  59  | 
  60  |       // Check Babajide balance = 350000
  61  |       const babajideUnpaid = (store.invoices || [])
  62  |         .filter((i) => i.tenant_id === "usr-tenant-babajide" && ["overdue", "pending", "partial"].includes(i.status))
  63  |         .reduce((s, i) => s + Number(i.balance ?? i.amount), 0);
  64  |       if (babajideUnpaid !== 350000) {
  65  |         issues.push(`Babajide unpaid balance expected 350000, got ${babajideUnpaid}`);
  66  |       }
  67  | 
  68  |       // Check Chinedu manager assignments (2 Deji, 2 Ngozi)
  69  |       const chineduLinks = (store.managers || []).filter((m) => m.userId === "usr-manager-chinedu");
  70  |       const dejiLink = chineduLinks.find((m) => m.landlordId === "usr-landlord-deji");
  71  |       const ngoziLink = chineduLinks.find((m) => m.landlordId === "usr-landlord-ngozi");
  72  |       if (!dejiLink || dejiLink.propertyIds.length !== 2) issues.push("Chinedu Deji property count != 2");
  73  |       if (!ngoziLink || ngoziLink.propertyIds.length !== 2) issues.push("Chinedu Ngozi property count != 2");
  74  | 
  75  |       // Check 3% platform fee rules, net = amount - fee, ledger sum, and zero offline payments in seed
  76  |       let sumReceiptFeesKobo = 0;
  77  |       let sumReceiptNetsKobo = 0;
  78  |       let sumReceiptAmountsKobo = 0;
  79  |       for (const rcp of store.receipts || []) {
  80  |         const method = String(rcp.method || rcp.payment_method || "").toLowerCase();
  81  |         if (method.includes("cash") || method.includes("offline")) {
  82  |           issues.push(`Receipt ${rcp.id} uses offline/cash payment method: ${method}`);
  83  |         }
  84  |         const amtKobo = Math.round(Number(rcp.amount || 0) * 100);
  85  |         const isRent = String(rcp.line_type || "rent").toLowerCase() === "rent";
  86  |         const expectedFeeKobo = isRent ? Number((BigInt(amtKobo) * 300n + 5000n) / 10000n) : 0;
  87  |         const actualFeeKobo = Number(rcp.platform_fee_kobo ?? Math.round(Number(rcp.fee || 0) * 100));
  88  |         const actualNetKobo = Number(rcp.landlord_net_kobo ?? Math.round(Number(rcp.net || 0) * 100));
  89  |         if (actualFeeKobo !== expectedFeeKobo) {
  90  |           issues.push(`Receipt ${rcp.id} fee ${actualFeeKobo} != expected 3% ${expectedFeeKobo}`);
  91  |         }
  92  |         if (actualNetKobo !== amtKobo - actualFeeKobo) {
  93  |           issues.push(`Receipt ${rcp.id} net ${actualNetKobo} != amount - fee (${amtKobo - actualFeeKobo})`);
  94  |         }
  95  |         sumReceiptFeesKobo += actualFeeKobo;
  96  |         sumReceiptNetsKobo += actualNetKobo;
  97  |         sumReceiptAmountsKobo += amtKobo;
  98  |       }
  99  | 
  100 |       const ledgerEarnedKobo = (store.platformFeeLedger || [])
  101 |         .filter((l) => l.status === "earned")
  102 |         .reduce((s, l) => s + Number(l.fee_kobo || 0), 0);
  103 |       if (ledgerEarnedKobo !== sumReceiptFeesKobo) {
  104 |         issues.push(`Platform fee ledger sum ${ledgerEarnedKobo} != receipt fees sum ${sumReceiptFeesKobo}`);
  105 |       }
```