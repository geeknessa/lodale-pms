import { test, expect } from "@playwright/test";

test.describe("End-to-End Application -> Lease -> Move-In -> Tenancy Flow", () => {
  test("Full lifecycle across Landlord, Manager, Tenant + Guarantor + A4 Print + 72h Expiry", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });

    // 1. Landlord logs in on tab 1
    const landlordPage = await context.newPage();
    await landlordPage.goto("/login", { waitUntil: "domcontentloaded" });
    await landlordPage.getByRole("button", { name: /Demo accounts/i }).click();
    await landlordPage.getByRole("button", { name: "Landlord (Deji)" }).click();
    await landlordPage.waitForURL(/\/dashboard\/landlord\/home/, { timeout: 20000 });

    // 2. Manager (Chinedu) logs in on tab 2
    const managerPage = await context.newPage();
    await managerPage.goto("/login", { waitUntil: "domcontentloaded" });
    await managerPage.getByRole("button", { name: /Demo accounts/i }).click();
    await managerPage.getByRole("button", { name: "Manager (Chinedu)" }).click();
    await managerPage.waitForURL(/\/dashboard\/manager/, { timeout: 20000 });
    const chooseDeji = managerPage.getByRole("button", { name: /Deji Adeyemi/i });
    if (await chooseDeji.isVisible().catch(() => false)) {
      await chooseDeji.click();
      await managerPage.waitForTimeout(300);
    }

    // 3. Tenant (Tunde) logs in on tab 3 and submits application on Katampe Heights
    const tenantPage = await context.newPage();
    await tenantPage.goto("/login", { waitUntil: "domcontentloaded" });
    await tenantPage.getByRole("button", { name: /Demo accounts/i }).click();
    await tenantPage.getByRole("button", { name: "Tenant (Tunde)" }).click();
    await tenantPage.waitForURL(/\/dashboard\/tenant\/home/, { timeout: 20000 });

    await tenantPage.goto("/apply/prop-katampe-heights?unit=Unit%20B1", { waitUntil: "domcontentloaded" });
    await tenantPage.getByText("This is my first time renting").waitFor({ state: "visible", timeout: 10000 });

    await tenantPage.getByPlaceholder(/Chevron|TechCorp/i).first().fill("Interswitch Group");
    await tenantPage.getByPlaceholder(/hr@company/i).first().fill("hr@interswitch.com");
    await tenantPage.getByText("This is my first time renting").click();
    await tenantPage.getByPlaceholder(/Chief John Doe/i).first().fill("Mrs. Shade Alabi");
    await tenantPage.getByPlaceholder(/\+234 801 234 5678/i).last().fill("+234 805 444 5566");

    const ruleBoxes = tenantPage.locator('input[type="checkbox"]:visible');
    const boxCount = await ruleBoxes.count();
    for (let i = 0; i < boxCount; i += 1) {
      await ruleBoxes.nth(i).check().catch(() => { });
    }

    await tenantPage.getByRole("button", { name: /Submit Rental Application/i }).first().click();
    await tenantPage.waitForURL(/\/dashboard\/tenant/, { timeout: 10000 });

    // Extract created application & guarantor token from store
    const appMeta = await tenantPage.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("lodale_demo_v1") || "{}");
      const app = (store.applications || []).find(
        (a) => a.tenant_id === "usr-tenant-tunde" && a.property_id === "prop-katampe-heights"
      );
      return { id: app?.id, gToken: app?.guarantor_token };
    });
    expect(appMeta.id).toBeTruthy();
    expect(appMeta.gToken).toBeTruthy();

    // 4. Manager (Chinedu) opens application drawer via deep link, sees Recommend (no Approve), shortlists
    await managerPage.goto(`/dashboard/manager/applications?open=${appMeta.id}`, { waitUntil: "domcontentloaded" });
    const chooseDejiAgain = managerPage.getByRole("button", { name: /Deji Adeyemi/i });
    if (await chooseDejiAgain.isVisible({ timeout: 2000 }).catch(() => false)) {
      await chooseDejiAgain.click();
      await managerPage.waitForTimeout(300);
    }
    await expect(managerPage.getByRole("button", { name: "Recommend" }).first()).toBeVisible({ timeout: 10000 });
    await managerPage.getByRole("button", { name: "Shortlist", exact: true }).click();
    await managerPage.waitForTimeout(300);

    // 5. Public Guarantor page verification
    const guarPage = await context.newPage();
    await guarPage.goto(`/guarantor/${appMeta.gToken}`, { waitUntil: "domcontentloaded" });
    await guarPage.getByPlaceholder(/11-digit NIN/i).fill("12345678901");
    await guarPage.getByRole("button", { name: "Verify NIN" }).click();
    await expect(guarPage.getByText("NIN Verified")).toBeVisible();
    await guarPage.getByPlaceholder(/Type your full name/i).fill("Mrs. Shade Alabi");
    await guarPage.getByRole("button", { name: /Confirm & Sign Guarantee/i }).click();
    await expect(guarPage.getByText("Guarantor Verified & Signed")).toBeVisible();
    await guarPage.close();

    // 6. Landlord approves & sends 72h offer
    await landlordPage.goto(`/dashboard/landlord/applications?open=${appMeta.id}`, { waitUntil: "domcontentloaded" });
    await landlordPage.getByRole("button", { name: /Approve & Send Offer/i }).click();
    await landlordPage.waitForTimeout(400);

    // 7. Tenant reviews 72h offer & accepts -> Lease v1 drafted
    await tenantPage.goto(`/dashboard/tenant/applications/${appMeta.id}`, { waitUntil: "domcontentloaded" });
    await expect(tenantPage.getByText(/Financial Breakdown/i)).toBeVisible({ timeout: 10000 });
    await tenantPage.getByRole("button", { name: /Accept Offer & Review Lease/i }).click();
    await tenantPage.waitForURL(/\/dashboard\/tenant\/documents/, { timeout: 10000 });

    // 8. Tenant signs Lease v1, Landlord countersigns -> Executed & Move-In Invoice issued
    const signLeaseBtn = tenantPage.getByRole("button", { name: "Sign Lease" }).first();
    await signLeaseBtn.waitFor({ state: "visible", timeout: 10000 });
    await signLeaseBtn.click();
    await tenantPage.waitForTimeout(500);

    const leaseMeta = await landlordPage.evaluate((appId) => {
      const store = JSON.parse(localStorage.getItem("lodale_demo_v1") || "{}");
      const l = (store.leases || []).find((x) => x.application_id === appId);
      return { id: l?.id };
    }, appMeta.id);
    expect(leaseMeta.id).toBeTruthy();

    await landlordPage.goto(`/dashboard/landlord/documents?open=${leaseMeta.id}`, { waitUntil: "domcontentloaded" });
    await landlordPage.getByRole("button", { name: "Countersign Lease" }).waitFor({ state: "visible", timeout: 10000 });
    await landlordPage.getByRole("button", { name: "Countersign Lease" }).click();
    await landlordPage.waitForTimeout(500);

    // 9. Print routes for Lease & Verify code
    await landlordPage.goto(`/documents/lease/${leaseMeta.id}/print`, { waitUntil: "domcontentloaded" });
    await expect(landlordPage.getByText("EXECUTED").first()).toBeVisible({ timeout: 10000 });

    // 10. Demo Clock +72h expiry check on a second offer-sent application
    await landlordPage.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("lodale_demo_v1") || "{}");
      store.applications.unshift({
        id: "app-expiry-test",
        property_id: "prop-palm-city",
        property_name: "Palm City",
        landlord_id: "usr-landlord-deji",
        tenant_id: "usr-tenant-tunde",
        tenant_name: "Tunde Alabi",
        status: "offer_sent",
        offer_expires_at: new Date(Date.now() + 24 * 3600000).toISOString(),
        created_at: new Date().toISOString(),
      });
      localStorage.setItem("lodale_demo_v1", JSON.stringify(store));
    });
    await landlordPage.goto("/dashboard/landlord/home", { waitUntil: "domcontentloaded" });
    await landlordPage.getByRole("button", { name: "Account menu" }).click();
    await landlordPage.getByRole("button", { name: "+72h" }).click();
    await landlordPage.waitForTimeout(400);

    const expiredStatus = await landlordPage.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("lodale_demo_v1") || "{}");
      return (store.applications || []).find((a) => a.id === "app-expiry-test")?.status;
    });
    expect(expiredStatus).toBe("offer_expired");

    await context.close();
  });
});
