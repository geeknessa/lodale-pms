import { test, expect } from "@playwright/test";
import {
  FRONTEND_URL,
  resetEmptyItDb,
  apiCall,
  apiRegisterWithNin,
  getIndicatorsFor,
  uiSignIn,
} from "./helpers.js";

test.describe("J8: Notifications & sidebar indicators — light up, pulse stops on open, action clears on completion (including by another user)", () => {
  test.beforeEach(() => {
    resetEmptyItDb();
  });

  test("tracks unseen pulse, action vs update clearing, cross-user resolution, and browser tab title", async ({ browser }) => {
    const landlord = await apiRegisterWithNin({
      role: "landlord",
      nin: "12345678901",
      email: "landlord.j8@lodale.test",
      phone: "08038000001",
      password: "Password123!",
    });
    await apiCall("POST", "/fees/disclosure/accept", { token: landlord.token, body: { accepted: true } });

    const tenant = await apiRegisterWithNin({
      role: "tenant",
      nin: "22222222222",
      email: "tenant.j8@lodale.test",
      phone: "08038000002",
      password: "Password123!",
    });

    const propRes = await apiCall("POST", "/properties", {
      token: landlord.token,
      body: {
        title: "Indicator Court",
        property_type: "Apartment",
        address: "11 Admiralty Rd, Lekki",
        city: "Lagos",
        state: "Lagos",
        description: "Test property for notification indicator map.",
        photos: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"],
        units: [{ unit_name: "U1", bedrooms: 2, bathrooms: 2, rent_amount: 1000000, payment_plan: "annual" }],
      },
    });
    const property = propRes.data?.property || propRes.data;
    const unit = (propRes.data?.units || property.units || [])[0];

    // 1. Tenant applies -> Landlord's /dashboard/landlord/applications indicator lights up with unseen pulse!
    const appRes = await apiCall("POST", "/applications", {
      token: tenant.token,
      body: { propertyId: property.id, unitId: unit.id, monthlyIncome: 500000, employer: "Co", moveInDate: "2026-12-01" },
    });
    const appId = (appRes.data?.application || appRes.data).id;

    const indBeforeOpen = await getIndicatorsFor(landlord.token);
    const appInd1 = indBeforeOpen?.byRoute?.["/dashboard/landlord/applications"];
    expect(appInd1?.count || 0).toBeGreaterThanOrEqual(1);
    expect(appInd1?.hasUnseen).toBe(true);

    // 2. Opening the page calls PATCH /notifications/seen -> pulse stops (hasUnseen=false), but ACTION count stays >= 1 until decided!
    const seenRes = await apiCall("PATCH", "/notifications/seen", {
      token: landlord.token,
      body: { category: "applications" },
    });
    expect(seenRes.ok).toBeTruthy();

    const indAfterOpen = await getIndicatorsFor(landlord.token);
    const appInd2 = indAfterOpen?.byRoute?.["/dashboard/landlord/applications"];
    expect(appInd2?.hasUnseen).toBe(false);
    expect(appInd2?.count || 0).toBeGreaterThanOrEqual(1);

    // 3. Landlord approves application -> Landlord's action clears (count drops to 0) AND Tenant's /dashboard/tenant/applications lights up!
    await apiCall("PATCH", `/applications/${appId}/status`, {
      token: landlord.token,
      body: { status: "approved" },
    });

    const indAfterDecision = await getIndicatorsFor(landlord.token);
    expect(indAfterDecision?.byRoute?.["/dashboard/landlord/applications"]?.count || 0).toBe(0);

    const tenantInd = await getIndicatorsFor(tenant.token);
    expect(tenantInd?.byRoute?.["/dashboard/tenant/applications"]?.count || 0).toBeGreaterThanOrEqual(1);

    // 4. Tenant accepts offer -> Tenant's application action clears; Lease document action lights up for tenant
    await apiCall("POST", `/applications/${appId}/accept-offer`, { token: tenant.token });
    const tenantIndAfterAccept = await getIndicatorsFor(tenant.token);
    expect(tenantIndAfterAccept?.byRoute?.["/dashboard/tenant/applications"]?.count || 0).toBe(0);

    // 5. Cross-user clearing: Tenant sends chat message -> Landlord's chat indicator lights up -> mark seen clears update item
    await apiCall("POST", "/chat", {
      token: tenant.token,
      body: { receiverId: landlord.user.id, message: "Hello landlord, ready to move in!" },
    });
    const chatIndBefore = await getIndicatorsFor(landlord.token);
    expect(chatIndBefore?.byRoute?.["/dashboard/landlord/chat"]?.count || 0).toBeGreaterThanOrEqual(1);

    // Verify browser tab title displays (n) Lodale when unread notifications exist
    const ctx = await browser.newContext();
    try {
      const page = await ctx.newPage();
      await uiSignIn(page, { email: "landlord.j8@lodale.test", password: "Password123!" });
      await page.goto(`${FRONTEND_URL}/dashboard/landlord/home`, { waitUntil: "networkidle" });
      await page.waitForTimeout(800);
      const title = await page.title();
      expect(title).toMatch(/\(\d+\)\s+.*Lodale/i);
    } finally {
      await ctx.close();
    }
  });
});
