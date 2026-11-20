import { test, expect } from "@playwright/test";

test.describe("Demo Data Consistency & Integrity", () => {
  test("Demo store referential integrity, derived balances, and manager scoping", async ({ page }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Demo accounts/i }).click();
    await page.getByRole("button", { name: "Landlord (Deji)" }).click();
    await page.waitForURL(/\/dashboard\/landlord\/home/, { timeout: 20000 });

    const report = await page.evaluate(() => {
      const store = JSON.parse(window.localStorage.getItem("lodale_demo_v1") || "{}");
      const userIds = new Set((store.users || []).map((u) => u.id));
      const propIds = new Set((store.properties || []).map((p) => p.id));
      const invById = new Map((store.invoices || []).map((i) => [i.id, i]));
      const issues = [];

      for (const inv of store.invoices || []) {
        if (!userIds.has(inv.tenant_id)) issues.push(`Invoice ${inv.id} missing tenant ${inv.tenant_id}`);
        if (!userIds.has(inv.landlord_id)) issues.push(`Invoice ${inv.id} missing landlord ${inv.landlord_id}`);
        if (!propIds.has(inv.property_id)) issues.push(`Invoice ${inv.id} missing property ${inv.property_id}`);
      }

      for (const rcp of store.receipts || []) {
        const inv = invById.get(rcp.invoice_id);
        if (!inv) {
          issues.push(`Receipt ${rcp.id} missing invoice ${rcp.invoice_id}`);
        } else {
          if (Number(inv.paid_amount) <= 0) issues.push(`Receipt ${rcp.id} points to unpaid invoice ${inv.id}`);
          if (Number(rcp.amount) !== Number(inv.paid_amount)) {
            issues.push(`Receipt ${rcp.id} amount ${rcp.amount} != paid ${inv.paid_amount}`);
          }
        }
      }

      for (const lease of store.leases || []) {
        if (!userIds.has(lease.tenant_id)) issues.push(`Lease ${lease.id} missing tenant ${lease.tenant_id}`);
        if (!propIds.has(lease.property_id)) issues.push(`Lease ${lease.id} missing property ${lease.property_id}`);
      }

      for (const app of store.applications || []) {
        if (!userIds.has(app.tenant_id)) issues.push(`Application ${app.id} missing tenant ${app.tenant_id}`);
        if (!propIds.has(app.property_id)) issues.push(`Application ${app.id} missing property ${app.property_id}`);
      }

      for (const m of store.maintenance || []) {
        if (!userIds.has(m.tenant_id)) issues.push(`Maintenance ${m.id} missing tenant ${m.tenant_id}`);
        if (!propIds.has(m.property_id)) issues.push(`Maintenance ${m.id} missing property ${m.property_id}`);
      }

      for (const n of store.notifications || []) {
        const uid = n.user_id || n.recipientId;
        if (!userIds.has(uid)) issues.push(`Notification ${n.id} missing recipient ${uid}`);
      }

      // Check Babajide balance = 350000
      const babajideUnpaid = (store.invoices || [])
        .filter((i) => i.tenant_id === "usr-tenant-babajide" && ["overdue", "pending", "partial"].includes(i.status))
        .reduce((s, i) => s + Number(i.balance ?? i.amount), 0);
      if (babajideUnpaid !== 350000) {
        issues.push(`Babajide unpaid balance expected 350000, got ${babajideUnpaid}`);
      }

      // Check Chinedu manager assignments (2 Deji, 2 Ngozi)
      const chineduLinks = (store.managers || []).filter((m) => m.userId === "usr-manager-chinedu");
      const dejiLink = chineduLinks.find((m) => m.landlordId === "usr-landlord-deji");
      const ngoziLink = chineduLinks.find((m) => m.landlordId === "usr-landlord-ngozi");
      if (!dejiLink || dejiLink.propertyIds.length !== 2) issues.push("Chinedu Deji property count != 2");
      if (!ngoziLink || ngoziLink.propertyIds.length !== 2) issues.push("Chinedu Ngozi property count != 2");

      return { version: store.version, issues };
    });

    expect(report.version).toBe(2);
    expect(report.issues).toEqual([]);
  });

  test("Rendered pages across roles contain no NaN/undefined/Your Home placeholders", async ({ browser }) => {
    const routesToCheck = [
      { button: "Landlord (Deji)", url: /\/dashboard\/landlord\/home/, path: "/dashboard/landlord/home" },
      { button: "Tenant (Babajide)", url: /\/dashboard\/tenant\/home/, path: "/dashboard/tenant/home" },
      { button: "Tenant (Amina)", url: /\/dashboard\/tenant\/home/, path: "/dashboard/tenant/home" },
      { button: "Tenant (Tunde)", url: /\/dashboard\/tenant\/home/, path: "/dashboard/tenant/home" },
      { button: "Admin", url: /\/admin\/overview/, path: "/admin/overview" },
    ];

    for (const item of routesToCheck) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto("/login", { waitUntil: "domcontentloaded" });
      await page.getByRole("button", { name: /Demo accounts/i }).click();
      await page.getByRole("button", { name: item.button }).click();
      await page.waitForURL(item.url, { timeout: 20000 });
      await page.waitForTimeout(600);
      const text = await page.locator("body").innerText();
      expect(text).not.toMatch(/\bNaN\b/);
      expect(text).not.toMatch(/\bundefined\b/);
      expect(text).not.toContain("Your Home");
      await context.close();
    }
  });
});

