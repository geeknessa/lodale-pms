import { test, expect } from "@playwright/test";

test.describe("Phase 1 Reproduction: Notification Faults", () => {
  test("Exposes missing event producers, missing document.title count, missing relative time, and mobile bell", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });

    const landlordPage = await context.newPage();
    await landlordPage.goto("/login", { waitUntil: "domcontentloaded" });
    await landlordPage.getByRole("button", { name: /Demo accounts/i }).click();
    await landlordPage.getByRole("button", { name: "Landlord (Deji)" }).click();
    await landlordPage.waitForURL(/\/dashboard\/landlord\/home/, { timeout: 20000 });

    const tenantPage = await context.newPage();
    await tenantPage.goto("/login", { waitUntil: "domcontentloaded" });
    await tenantPage.getByRole("button", { name: /Demo accounts/i }).click();
    await tenantPage.getByRole("button", { name: "Tenant (Babajide)" }).click();
    await tenantPage.waitForURL(/\/dashboard\/tenant\/home/, { timeout: 20000 });

    const beforeMaintenanceNotifs = await landlordPage.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("lodale_demo_v1") || "{}");
      return (store.notifications || []).filter(
        (n) => n.user_id === "usr-landlord-deji" && String(n.type || n.category).includes("maintenance")
      ).length;
    });

    // Tenant creates a maintenance request via API inside browser
    await tenantPage.evaluate(async () => {
      const token = sessionStorage.getItem("lodale_token");
      await fetch("/api/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          propertyId: "prop-katampe-heights",
          title: "Leaking Kitchen Pipe",
          description: "Water dripping under sink",
          priority: "urgent",
          category: "Plumbing",
        }),
      });
    });

    // Check if landlord got a maintenance notification (expected to FAIL right now)
    const afterMaintenanceNotifs = await landlordPage.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("lodale_demo_v1") || "{}");
      return (store.notifications || []).filter(
        (n) => n.user_id === "usr-landlord-deji" && String(n.type || n.category).includes("maintenance")
      ).length;
    });

    // Check document.title count (expected to FAIL right now)
    const docTitle = await landlordPage.title();

    console.log("REPRO RESULT:", {
      beforeMaintenanceNotifs,
      afterMaintenanceNotifs,
      docTitle,
    });

    expect(afterMaintenanceNotifs).toBeGreaterThan(beforeMaintenanceNotifs);
    expect(docTitle).toMatch(/^\(\d+\)\s+Lodale/);

    await context.close();
  });
});

