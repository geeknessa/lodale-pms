import { test, expect } from "@playwright/test";
import {
  resetEmptyItDb,
  createItAdmin,
  apiCall,
  apiRegisterWithNin,
  getNotificationsFor,
} from "./helpers.js";

test.describe("J7: Alternative ID (no NIN) -> Pending -> Blocked from listing, applying & paying -> Admin approves -> Unblocked", () => {
  test.beforeEach(() => {
    resetEmptyItDb();
    createItAdmin({ email: "admin.j7@lodale.test", password: "Password123!", firstName: "Verify", lastName: "Admin" });
  });

  test("blocks pending alt-ID users from listing, applying and paying until admin approves", async () => {
    const adminLogin = await apiCall("POST", "/auth/login", {
      body: { email: "admin.j7@lodale.test", password: "Password123!", portal: "admin" },
    });
    const adminToken = adminLogin.data.token;

    // Verified landlord creates a live property so pending tenant has something to try applying to
    const verifiedLandlord = await apiRegisterWithNin({
      role: "landlord",
      nin: "12345678901",
      email: "vlandlord.j7@lodale.test",
      phone: "08037000001",
      password: "Password123!",
    });
    await apiCall("POST", "/fees/disclosure/accept", { token: verifiedLandlord.token, body: { accepted: true } });
    const propRes = await apiCall("POST", "/properties", {
      token: verifiedLandlord.token,
      body: {
        title: "Ikeja GRA Duplex",
        property_type: "Apartment",
        address: "7 Isaac John St, Ikeja GRA",
        city: "Lagos",
        state: "Lagos",
        description: "Verified listing for J7 test.",
        photos: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"],
        units: [{ unit_name: "Flat A", bedrooms: 2, bathrooms: 2, rent_amount: 1000000, payment_plan: "annual" }],
      },
    });
    const liveProp = propRes.data?.property || propRes.data;
    const liveUnit = (propRes.data?.units || liveProp.units || [])[0];

    // 1. Landlord WITHOUT NIN signs up + uploads alternative ID -> status = 'pending'
    const pendingLandlord = await apiCall("POST", "/auth/register", {
      body: {
        email: "altlandlord.j7@lodale.test",
        phone: "08037000002",
        password: "Password123!",
        firstName: "Ngozi",
        lastName: "Passport",
        role: "landlord",
        primary_role: "landlord",
      },
    });
    expect(pendingLandlord.status).toBe(201);
    const plToken = pendingLandlord.data.token;
    await apiCall("POST", "/fees/disclosure/accept", { token: plToken, body: { accepted: true } });

    const docUploadL = await apiCall("POST", "/verifications", {
      token: plToken,
      body: {
        documentType: "international_passport",
        documentData: Buffer.from("fake-passport-image-bytes").toString("base64"),
        fileName: "passport.jpg",
        fullName: "Ngozi Passport",
      },
    });
    expect(docUploadL.status).toBe(201);

    // Pending landlord MUST be blocked (403 VERIFICATION_REQUIRED) from creating a property!
    const blockedProp = await apiCall("POST", "/properties", {
      token: plToken,
      body: {
        title: "Blocked Listing",
        property_type: "Apartment",
        address: "1 Test Rd",
        city: "Lagos",
        state: "Lagos",
        description: "Should be blocked while pending.",
        photos: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"],
        units: [{ unit_name: "U1", bedrooms: 1, bathrooms: 1, rent_amount: 500000, payment_plan: "annual" }],
      },
    });
    expect(blockedProp.status).toBe(403);
    expect(blockedProp.data.code).toBe("VERIFICATION_REQUIRED");

    // 2. Tenant WITHOUT NIN signs up + uploads alternative ID -> blocked from applying & paying
    const pendingTenant = await apiCall("POST", "/auth/register", {
      body: {
        email: "alttenant.j7@lodale.test",
        phone: "08037000003",
        password: "Password123!",
        firstName: "Tunde",
        lastName: "Permit",
        role: "tenant",
        primary_role: "tenant",
      },
    });
    expect(pendingTenant.status).toBe(201);
    const ptToken = pendingTenant.data.token;

    const docUploadT = await apiCall("POST", "/verifications", {
      token: ptToken,
      body: {
        documentType: "residence_permit",
        documentData: Buffer.from("fake-permit-image-bytes").toString("base64"),
        fileName: "permit.jpg",
        fullName: "Tunde Permit",
      },
    });
    expect(docUploadT.status).toBe(201);

    const blockedApp = await apiCall("POST", "/applications", {
      token: ptToken,
      body: { propertyId: liveProp.id, unitId: liveUnit.id, monthlyIncome: 300000, employer: "Co", moveInDate: "2026-12-01" },
    });
    expect(blockedApp.status).toBe(403);
    expect(blockedApp.data.code).toBe("VERIFICATION_REQUIRED");

    const blockedPay = await apiCall("POST", "/payments/initialize", {
      token: ptToken,
      body: { invoiceIds: ["00000000-0000-0000-0000-000000000001"] },
    });
    expect(blockedPay.status).toBe(403);
    expect(blockedPay.data.code).toBe("VERIFICATION_REQUIRED");

    // 3. Admin views /api/admin/verifications and approves BOTH
    const queueRes = await apiCall("GET", "/admin/verifications", { token: adminToken });
    expect(queueRes.ok).toBeTruthy();
    const lVer = queueRes.data.find((v) => v.user_id === pendingLandlord.data.user.id);
    const tVer = queueRes.data.find((v) => v.user_id === pendingTenant.data.user.id);
    expect(lVer?.id).toBeTruthy();
    expect(tVer?.id).toBeTruthy();

    const approveL = await apiCall("PATCH", `/admin/verifications/${lVer.id}`, {
      token: adminToken,
      body: { status: "approved", note: "Valid passport" },
    });
    expect(approveL.ok).toBeTruthy();

    const approveT = await apiCall("PATCH", `/admin/verifications/${tVer.id}`, {
      token: adminToken,
      body: { status: "approved", note: "Valid residence permit" },
    });
    expect(approveT.ok).toBeTruthy();

    // 4. Both users are notified and UNBLOCKED!
    const unblockedProp = await apiCall("POST", "/properties", {
      token: plToken,
      body: {
        title: "Now Unblocked Listing",
        property_type: "Apartment",
        address: "2 Unblocked Rd",
        city: "Lagos",
        state: "Lagos",
        description: "Listing created right after admin ID approval.",
        photos: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"],
        units: [{ unit_name: "U1", bedrooms: 2, bathrooms: 2, rent_amount: 800000, payment_plan: "annual" }],
      },
    });
    expect(unblockedProp.status).toBe(201);

    const unblockedApp = await apiCall("POST", "/applications", {
      token: ptToken,
      body: { propertyId: liveProp.id, unitId: liveUnit.id, monthlyIncome: 300000, employer: "Co", moveInDate: "2026-12-01" },
    });
    expect(unblockedApp.status).toBe(201);

    const ptNotifs = await getNotificationsFor(ptToken);
    expect(ptNotifs.some((n) => String(n.title).toLowerCase().includes("approved"))).toBeTruthy();
  });
});
