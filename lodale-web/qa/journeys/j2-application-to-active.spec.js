import { test, expect } from "@playwright/test";
import {
  FRONTEND_URL,
  resetEmptyItDb,
  apiCall,
  apiRegisterWithNin,
  sendSignedPaystackWebhook,
  uiSignIn,
  readOutboxEntries,
  getNotificationsFor,
} from "./helpers.js";

test.describe("J2: Application -> Request info -> Manager recommend -> Approve -> Accept -> Lease change/revise -> Sign -> Pay -> Checklist -> Active -> Competing closed", () => {
  test.beforeEach(() => {
    resetEmptyItDb();
  });

  test("complete F4 tenancy lifecycle across landlord, manager, winning tenant and competing tenant", async ({ browser }) => {
    const landlord = await apiRegisterWithNin({
      role: "landlord",
      nin: "12345678901",
      email: "landlord.j2@lodale.test",
      phone: "08031000001",
      password: "Password123!",
    });
    // Accept L0 fee disclaimer
    await apiCall("POST", "/fees/disclosure/accept", { token: landlord.token, body: { accepted: true } });

    const tenant1 = await apiRegisterWithNin({
      role: "tenant",
      nin: "22222222222",
      email: "tenant1.j2@example.com",
      phone: "08031000002",
      password: "Password123!",
    });
    const tenant2 = await apiRegisterWithNin({
      role: "tenant",
      nin: "33333333333",
      email: "tenant2.j2@lodale.test",
      phone: "08031000003",
      password: "Password123!",
    });

    // Create property + unit
    const propRes = await apiCall("POST", "/properties", {
      token: landlord.token,
      body: {
        title: "Ikoyi Crest Apartments",
        property_type: "Apartment",
        address: "8 Bourdillon Road, Ikoyi",
        city: "Lagos",
        state: "Lagos",
        description: "Luxury 2-bed flat with serviced compound and 24-hour security.",
        photos: ["https://example.com/a.jpg", "https://example.com/b.jpg", "https://example.com/c.jpg"],
        units: [
          {
            unit_name: "Unit 2B",
            bedrooms: 2,
            bathrooms: 2,
            rent_amount: 1000000,
            payment_plan: "annual",
            service_charge: 100000,
            caution_deposit: 100000,
          },
        ],
      },
    });
    expect(propRes.status).toBe(201);
    const property = propRes.data?.property || propRes.data;
    const unit = (propRes.data?.units || property.units || [])[0];
    expect(unit?.id).toBeTruthy();

    // Invite & onboard manager
    const invRes = await apiCall("POST", "/managers/invite", {
      token: landlord.token,
      body: {
        name: "Chinedu Manager",
        email: "mgr.j2@lodale.test",
        phone: "08031000004",
        propertyIds: [property.id],
        permissions: { review_applications: true, decide_applications: false, create_leases: true },
        costLimitKobo: 5000000,
      },
    });
    expect(invRes.status).toBe(201);
    const inviteEntry = readOutboxEntries().find((e) => e.to === "mgr.j2@lodale.test" && e.type === "manager_invite");
    expect(inviteEntry?.metadata?.inviteToken).toBeTruthy();

    const manager = await apiRegisterWithNin({
      role: "manager",
      nin: "44444444444",
      email: "mgr.j2@lodale.test",
      phone: "08031000004",
      password: "Password123!",
      inviteToken: inviteEntry.metadata.inviteToken,
    });

    // Both tenants apply for the same unit
    const app1Res = await apiCall("POST", "/applications", {
      token: tenant1.token,
      body: { propertyId: property.id, unitId: unit.id, monthlyIncome: 500000, employer: "Paystack NG", moveInDate: "2026-12-01" },
    });
    expect(app1Res.status).toBe(201);
    const app1 = app1Res.data?.application || app1Res.data;

    const app2Res = await apiCall("POST", "/applications", {
      token: tenant2.token,
      body: { propertyId: property.id, unitId: unit.id, monthlyIncome: 450000, employer: "Flutterwave", moveInDate: "2026-12-01" },
    });
    expect(app2Res.status).toBe(201);
    const app2 = app2Res.data?.application || app2Res.data;

    // 1. Landlord requests more info from tenant1
    const reqInfoRes = await apiCall("POST", `/applications/${app1.id}/request-info`, {
      token: landlord.token,
      body: { message: "Please provide employment confirmation letter." },
    });
    expect(reqInfoRes.ok).toBeTruthy();
    expect(reqInfoRes.data.status).toBe("info_requested");

    // 2. Tenant1 answers info request
    const respInfoRes = await apiCall("POST", `/applications/${app1.id}/respond-info`, {
      token: tenant1.token,
      body: { response: "Attached confirmation letter from HR." },
    });
    expect(respInfoRes.ok).toBeTruthy();
    expect(respInfoRes.data.status).toBe("under_review");

    // 3. Manager recommends tenant1 (cannot decide directly since decide_applications=false)
    const recRes = await apiCall("POST", `/applications/${app1.id}/recommend`, {
      token: manager.token,
      actingFor: landlord.user.id,
      body: { recommendation: "approve", note: "Strong income and clean history." },
    });
    expect(recRes.ok).toBeTruthy();

    // 4. Landlord approves tenant1 -> offer_sent (72h window)
    const approveRes = await apiCall("PATCH", `/applications/${app1.id}/status`, {
      token: landlord.token,
      body: { status: "approved" },
    });
    expect(approveRes.ok).toBeTruthy();

    // 5. Tenant1 accepts offer -> creates draft lease
    const acceptOfferRes = await apiCall("POST", `/applications/${app1.id}/accept-offer`, {
      token: tenant1.token,
    });
    expect(acceptOfferRes.ok).toBeTruthy();
    const lease = acceptOfferRes.data.lease;
    expect(lease?.id).toBeTruthy();

    // 6. Tenant requests a lease change, landlord revises lease (v2)
    const changeRes = await apiCall("POST", `/leases/${lease.id}/request-change`, {
      token: tenant1.token,
      body: { field: "payment_plan", requestedValue: "bi-annual", reason: "Prefer paying twice a year" },
    });
    expect(changeRes.ok).toBeTruthy();

    const reviseRes = await apiCall("POST", `/leases/${lease.id}/revise`, {
      token: landlord.token,
      body: { payment_plan: "bi-annual", note: "Updated to bi-annual schedule as requested." },
    });
    expect(reviseRes.ok).toBeTruthy();
    expect(Number(reviseRes.data.version || 2)).toBeGreaterThanOrEqual(2);

    // 7. Both tenant and landlord sign lease (proving 400 Already signed bug is fixed!)
    const tSign = await apiCall("PATCH", `/leases/${lease.id}/sign`, {
      token: tenant1.token,
      body: { typedFullName: "Amina Bello", acceptedDeclaration: true },
    });
    expect(tSign.ok).toBeTruthy();

    const lSign = await apiCall("PATCH", `/leases/${lease.id}/sign`, {
      token: landlord.token,
      body: { typedFullName: "Babajide Adeyemi", acceptedDeclaration: true },
    });
    expect(lSign.ok).toBeTruthy();

    // 8. Move-in invoice exists & tenant pays via Paystack signed webhook simulation
    const invList = await apiCall("GET", "/rent/invoices", { token: tenant1.token });
    const invoices = Array.isArray(invList.data) ? invList.data : invList.data?.invoices || [];
    expect(invoices.length).toBeGreaterThanOrEqual(1);
    const moveInInv = invoices[0];

    const initPay = await apiCall("POST", "/payments/initialize", {
      token: tenant1.token,
      body: { invoiceIds: [moveInInv.id] },
    });
    expect(initPay.status).toBe(201);
    // Tenant MUST NOT receive platform fee breakdown on initialize
    expect(initPay.data.platformFeeKobo).toBeUndefined();
    expect(initPay.data.landlordNetKobo).toBeUndefined();

    const whRes = await sendSignedPaystackWebhook({
      event: "charge.success",
      data: {
        reference: initPay.data.reference,
        amount: initPay.data.amountKobo,
        currency: "NGN",
        channel: "card",
        id: 99001122,
      },
    });
    expect(whRes.ok).toBeTruthy();

    // Receipt exists
    const receiptsRes = await apiCall("GET", "/receipts", { token: tenant1.token });
    expect(Array.isArray(receiptsRes.data) && receiptsRes.data.length >= 1).toBeTruthy();

    // 9. Move-in checklist submitted & lease activated -> competing applicant closed
    const checkRes = await apiCall("POST", `/leases/${lease.id}/move-in-checklist`, {
      token: tenant1.token,
      body: { items: [{ room: "Living Room", condition: "good", notes: "Clean walls and AC working" }], signed: true },
    });
    expect(checkRes.ok).toBeTruthy();

    const activateRes = await apiCall("POST", `/leases/${lease.id}/activate`, {
      token: landlord.token,
    });
    expect(activateRes.ok).toBeTruthy();
    expect(activateRes.data.lease.status).toBe("active");
    expect(activateRes.data.closedCompetingCount).toBe(1);

    // 10. Verify competing applicant (tenant2) was closed & notified
    const t2Apps = await apiCall("GET", "/applications/my-applications", { token: tenant2.token });
    const t2List = Array.isArray(t2Apps.data) ? t2Apps.data : t2Apps.data?.applications || [];
    const closedApp = t2List.find((a) => a.id === app2.id);
    expect(closedApp?.status).toBe("closed_unit_let");

    const t2Notifs = await getNotificationsFor(tenant2.token);
    expect(t2Notifs.some((n) => String(n.title || n.body).toLowerCase().includes("let") || String(n.type).includes("closed"))).toBeTruthy();

    // 11. Verify Tenant1 dashboard in browser reflects active tenancy
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await uiSignIn(page, { email: "tenant1.j2@example.com", password: "Password123!" });
      await page.goto(`${FRONTEND_URL}/dashboard/tenant/home`, { waitUntil: "networkidle" });
      await expect(page.getByText(/Ikoyi Crest/i)).toBeVisible({ timeout: 15000 });
    } finally {
      await ctx.close();
    }
  });
});
