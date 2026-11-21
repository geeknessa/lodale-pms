import { test, expect } from "@playwright/test";
import {
  FRONTEND_URL,
  resetEmptyItDb,
  apiCall,
  apiRegisterWithNin,
  uiSignIn,
  readOutboxEntries,
  getNotificationsFor,
} from "./helpers.js";

test.describe("J4: Maintenance request through resolution including manager cost-limit approval", () => {
  test.beforeEach(() => {
    resetEmptyItDb();
  });

  test("tenant files repair, manager hits cost limit, landlord approves, repair resolved & tenant confirms", async ({ browser }) => {
    const landlord = await apiRegisterWithNin({
      role: "landlord",
      nin: "12345678901",
      email: "landlord.j4@lodale.test",
      phone: "08034000001",
      password: "Password123!",
    });
    await apiCall("POST", "/fees/disclosure/accept", { token: landlord.token, body: { accepted: true } });

    const tenant = await apiRegisterWithNin({
      role: "tenant",
      nin: "22222222222",
      email: "tenant.j4@lodale.test",
      phone: "08034000002",
      password: "Password123!",
    });

    const propRes = await apiCall("POST", "/properties", {
      token: landlord.token,
      body: {
        title: "Yaba Heights",
        property_type: "Apartment",
        address: "42 Herbert Macaulay, Yaba",
        city: "Lagos",
        state: "Lagos",
        description: "Well-maintained apartment block in Yaba.",
        photos: ["https://example.com/y1.jpg", "https://example.com/y2.jpg", "https://example.com/y3.jpg"],
        units: [{ unit_name: "Flat 3", bedrooms: 2, bathrooms: 2, rent_amount: 800000, payment_plan: "annual" }],
      },
    });
    const property = propRes.data?.property || propRes.data;
    const unit = (propRes.data?.units || property.units || [])[0];

    // Activate tenancy
    const appRes = await apiCall("POST", "/applications", {
      token: tenant.token,
      body: { propertyId: property.id, unitId: unit.id, monthlyIncome: 300000, employer: "Co", moveInDate: "2026-11-21" },
    });
    const appId = (appRes.data?.application || appRes.data).id;
    await apiCall("PATCH", `/applications/${appId}/status`, { token: landlord.token, body: { status: "approved" } });
    const acceptRes = await apiCall("POST", `/applications/${appId}/accept-offer`, { token: tenant.token });
    const leaseId = acceptRes.data.lease.id;
    await apiCall("PATCH", `/leases/${leaseId}/sign`, { token: tenant.token, body: { typedFullName: "Amina Bello", acceptedDeclaration: true } });
    await apiCall("PATCH", `/leases/${leaseId}/sign`, { token: landlord.token, body: { typedFullName: "Babajide Adeyemi", acceptedDeclaration: true } });
    await apiCall("POST", `/leases/${leaseId}/activate`, { token: landlord.token });

    // Invite & onboard manager with ₦50,000 (5,000,000 kobo) cost limit
    await apiCall("POST", "/managers/invite", {
      token: landlord.token,
      body: {
        name: "Chinedu Manager",
        email: "mgr.j4@lodale.test",
        phone: "08034000003",
        propertyIds: [property.id],
        permissions: { manage_repairs: true },
        costLimitKobo: 5000000,
      },
    });
    const invToken = readOutboxEntries().find((e) => e.to === "mgr.j4@lodale.test")?.metadata?.inviteToken;
    const manager = await apiRegisterWithNin({
      role: "manager",
      nin: "44444444444",
      email: "mgr.j4@lodale.test",
      phone: "08034000003",
      password: "Password123!",
      inviteToken: invToken,
    });

    // 1. Tenant files urgent maintenance request
    const ticketRes = await apiCall("POST", "/maintenance", {
      token: tenant.token,
      body: {
        property_id: property.id,
        unit_id: unit.id,
        title: "Generator starter failed",
        category: "Generator",
        priority: "urgent",
        description: "Standby generator won't start since morning.",
      },
    });
    expect(ticketRes.status).toBe(201);
    const ticket = ticketRes.data?.request || ticketRes.data;

    // 2. Manager tries to approve repair costing ₦120,000 (above ₦50,000 limit) -> 403 COST_LIMIT_EXCEEDED
    const overLimit = await apiCall("PATCH", `/maintenance/${ticket.id}`, {
      token: manager.token,
      actingFor: landlord.user.id,
      body: { status: "in_progress", estimatedCostKobo: 12000000, assignedContractor: "Emeka Power Tech" },
    });
    expect(overLimit.status).toBe(403);

    // 3. Manager submits approval request to landlord
    const approvalReq = await apiCall("POST", "/manager/approvals", {
      token: manager.token,
      actingFor: landlord.user.id,
      body: {
        actionType: "maintenance_cost",
        targetId: ticket.id,
        title: "Approve ₦120,000 generator starter replacement",
        amountKobo: 12000000,
        note: "Exceeds ₦50,000 manager cost limit",
      },
    });
    expect(approvalReq.status).toBe(201);

    // 4. Landlord approves once & updates ticket to resolved with actualCostKobo
    const decided = await apiCall("PATCH", `/managers/approvals/${approvalReq.data.id}`, {
      token: landlord.token,
      body: { decision: "approved_once" },
    });
    expect(decided.ok).toBeTruthy();

    const resolveRes = await apiCall("PATCH", `/maintenance/${ticket.id}`, {
      token: landlord.token,
      body: { status: "resolved", actualCostKobo: 11500000, resolutionNote: "Starter replaced and tested." },
    });
    expect(resolveRes.ok).toBeTruthy();

    // 5. Tenant receives notification and confirms resolution -> closed
    const tNotifs = await getNotificationsFor(tenant.token);
    expect(tNotifs.some((n) => String(n.type || n.event_type).includes("maintenance"))).toBeTruthy();

    const confirmRes = await apiCall("POST", `/maintenance/${ticket.id}/confirm`, { token: tenant.token });
    expect(confirmRes.ok).toBeTruthy();
    expect(String(confirmRes.data.status).toLowerCase()).toBe("closed");

    // 6. Verify Tenant Maintenance page renders as a table (not cards) with the closed ticket
    const ctx = await browser.newContext();
    try {
      const page = await ctx.newPage();
      await uiSignIn(page, { email: "tenant.j4@lodale.test", password: "Password123!" });
      await page.goto(`${FRONTEND_URL}/dashboard/tenant/maintenance`, { waitUntil: "networkidle" });
      await expect(page.locator("table").first()).toBeVisible({ timeout: 15000 });
      await expect(page.getByText("Generator starter failed").first()).toBeVisible();
    } finally {
      await ctx.close();
    }
  });
});
