import { test, expect } from "@playwright/test";
import {
  FRONTEND_URL,
  resetEmptyItDb,
  createItAdmin,
  apiCall,
  apiRegisterWithNin,
  sendSignedPaystackWebhook,
  uiSignIn,
} from "./helpers.js";

test.describe("J11: Full Write Review Drawer flow & Landlord Card contact gating", () => {
  test.beforeEach(() => {
    resetEmptyItDb();
  });

  test("Landlord Card hides contacts before signing, unlocks after signing, and full double-blind review flow completes", async ({ page }) => {
    const landlord = await apiRegisterWithNin({
      role: "landlord",
      nin: "12345678901",
      email: "landlord.j11@lodale.test",
      phone: "08031110001",
      password: "Password123!",
    });
    await apiCall("POST", "/fees/disclosure/accept", { token: landlord.token, body: { accepted: true } });

    const tenant = await apiRegisterWithNin({
      role: "tenant",
      nin: "22222222222",
      email: "tenant.j11@example.com",
      phone: "08031110002",
      password: "Password123!",
    });

    const adminEmail = "admin.j11@lodale.test";
    const adminPassword = "AdminPassword123!";
    createItAdmin({ email: adminEmail, password: adminPassword });
    const adminLogin = await apiCall("POST", "/auth/admin/login", {
      body: { email: adminEmail, password: adminPassword },
    });

    const propRes = await apiCall("POST", "/properties", {
      token: landlord.token,
      body: {
        title: "Victoria Court",
        property_type: "apartment",
        address: "14 Adeola Odeku, VI",
        city: "Lagos",
        state: "Lagos",
        description: "Modern apartment in Victoria Island.",
        photos: ["https://example.com/v1.jpg", "https://example.com/v2.jpg"],
        units: [{ unit_name: "Flat 3", bedrooms: 2, bathrooms: 2, rent_amount: 1500000, payment_plan: "annual", caution_deposit: 150000 }],
      },
    });
    const property = propRes.data.property || propRes.data;
    const unit = (propRes.data.units || property.units || [])[0];

    await apiCall("POST", `/admin/properties/${property.id}/review`, {
      token: adminLogin.data.token,
      body: { action: "approve", notes: "Verified" },
    });

    const appRes = await apiCall("POST", "/applications", {
      token: tenant.token,
      body: { propertyId: property.id, unitId: unit.id },
    });
    const appId = appRes.data.application.id;
    await apiCall("POST", `/applications/${appId}/approve`, {
      token: landlord.token,
      body: { annualRentKobo: 150000000, paymentPlan: "annual" },
    });
    const accRes = await apiCall("POST", `/applications/${appId}/offer/accept`, { token: tenant.token });
    const leaseId = accRes.data.lease.id;
    const tenancyId = accRes.data.lease.tenancy_id;

    // Before signing: GET /tenancies/:id MUST hide phone & email
    const beforeSign = await apiCall("GET", `/tenancies/${tenancyId}`, { token: tenant.token });
    expect(beforeSign.status).toBe(200);
    expect(beforeSign.data.contactsUnlocked).toBe(false);
    expect(beforeSign.data.landlord.phone).toBeNull();
    expect(beforeSign.data.landlord.email).toBeNull();

    // Sign both sides -> contacts unlocked
    await apiCall("PATCH", `/leases/${leaseId}/sign`, {
      token: tenant.token,
      body: { typedName: "Tenant J11", acceptedDeclaration: true },
    });
    await apiCall("PATCH", `/leases/${leaseId}/sign`, {
      token: landlord.token,
      body: { typedName: "Landlord J11", acceptedDeclaration: true },
    });

    // Pay move-in invoice so tenancy is ready & endable
    const invList = await apiCall("GET", "/rent/invoices", { token: tenant.token });
    const inv = (Array.isArray(invList.data) ? invList.data : invList.data?.invoices || [])[0];
    const initPay = await apiCall("POST", "/payments/initialize", {
      token: tenant.token,
      body: { invoiceIds: [inv.id] },
    });
    await sendSignedPaystackWebhook({
      event: "charge.success",
      data: { reference: initPay.data.reference, amount: initPay.data.amountKobo, currency: "NGN", channel: "card", id: 99111111 },
    });

    // Tenant signs in -> sees Landlord Card with unlocked phone & email + View profile
    await uiSignIn(page, { email: "tenant.j11@example.com", password: "Password123!" });
    await page.goto(`${FRONTEND_URL}/dashboard/tenant/home`);
    await expect(page.getByText("landlord.j11@lodale.test")).toBeVisible();
    await expect(page.getByText("08031110001")).toBeVisible();
    await expect(page.getByRole("button", { name: "View profile" })).toBeVisible();

    // End tenancy -> Tenant Home shows "Rate your landlord" -> Tenant submits review via WriteReviewDrawer
    await apiCall("POST", `/tenancies/${tenancyId}/end`, {
      token: landlord.token,
      body: { reason: "Lease completed", waiveUnpaid: true, waiveReason: "Done" },
    });
    await page.reload();
    await page.getByRole("button", { name: "Rate your landlord" }).click();
    await expect(page.getByText(/Both reviews stay hidden until you have both submitted, or 14 days have passed/i)).toBeVisible();
    await page.locator("#write-review-text").fill("Very responsive and fair landlord.");
    await page.getByRole("button", { name: "Submit review" }).click();
    await expect(page.getByText("Waiting for the other review", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Close", exact: true }).click();

    // Landlord submits review -> published!
    const lRev = await apiCall("POST", "/reviews", {
      token: landlord.token,
      body: {
        tenancyId,
        ratings: { payment_reliability: 5, property_condition: 5, communication: 5, overall: 5 },
        text: "Great tenant!",
        wouldRentAgain: true,
      },
    });
    expect(lRev.status).toBe(201);
    expect(lRev.data.revealed).toBe(true);

    // Deposit settlement now succeeds
    const depRes = await apiCall("POST", `/tenancies/${tenancyId}/deposit-settlement`, {
      token: landlord.token,
      body: { deductions: [], note: "Full deposit returned" },
    });
    expect(depRes.status).toBe(200);
  });
});

