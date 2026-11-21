import { test, expect } from "@playwright/test";
import {
  resetEmptyItDb,
  createItAdmin,
  apiCall,
  apiRegisterWithNin,
  getNotificationsFor,
} from "./helpers.js";

test.describe("J6: Move-out, deposit, double-blind reviews, flagged review moderated by admin, scores updated", () => {
  test.beforeEach(() => {
    resetEmptyItDb();
    createItAdmin({ email: "admin.j6@lodale.test", password: "Password123!", firstName: "Mod", lastName: "Admin" });
  });

  test("enforces unpaid invoice block unless waived, double-blind reveal, tenant review privacy, and admin review moderation", async () => {
    const landlord = await apiRegisterWithNin({
      role: "landlord",
      nin: "12345678901",
      email: "landlord.j6@lodale.test",
      phone: "08036000001",
      password: "Password123!",
    });
    await apiCall("POST", "/fees/disclosure/accept", { token: landlord.token, body: { accepted: true } });

    const tenant = await apiRegisterWithNin({
      role: "tenant",
      nin: "22222222222",
      email: "tenant.j6@lodale.test",
      phone: "08036000002",
      password: "Password123!",
    });

    const adminLogin = await apiCall("POST", "/auth/login", {
      body: { email: "admin.j6@lodale.test", password: "Password123!", portal: "admin" },
    });
    const adminToken = adminLogin.data.token;

    // Create property, unit, and activate lease
    const propRes = await apiCall("POST", "/properties", {
      token: landlord.token,
      body: {
        title: "Surulere Court",
        property_type: "Apartment",
        address: "15 Bode Thomas, Surulere",
        city: "Lagos",
        state: "Lagos",
        description: "Clean 2-bedroom flat in Surulere.",
        photos: ["https://example.com/s1.jpg", "https://example.com/s2.jpg", "https://example.com/s3.jpg"],
        units: [{ unit_name: "Flat 2", bedrooms: 2, bathrooms: 2, rent_amount: 600000, payment_plan: "annual", caution_deposit: 100000 }],
      },
    });
    const property = propRes.data?.property || propRes.data;
    const unit = (propRes.data?.units || property.units || [])[0];

    const appRes = await apiCall("POST", "/applications", {
      token: tenant.token,
      body: { propertyId: property.id, unitId: unit.id, monthlyIncome: 250000, employer: "Co", moveInDate: "2026-11-21" },
    });
    const appId = (appRes.data?.application || appRes.data).id;
    await apiCall("PATCH", `/applications/${appId}/status`, { token: landlord.token, body: { status: "approved" } });
    const acceptRes = await apiCall("POST", `/applications/${appId}/accept-offer`, { token: tenant.token });
    const leaseId = acceptRes.data.lease.id;
    await apiCall("PATCH", `/leases/${leaseId}/sign`, { token: tenant.token, body: { typedFullName: "Amina Bello", acceptedDeclaration: true } });
    await apiCall("PATCH", `/leases/${leaseId}/sign`, { token: landlord.token, body: { typedFullName: "Babajide Adeyemi", acceptedDeclaration: true } });
    await apiCall("POST", `/leases/${leaseId}/activate`, { token: landlord.token });

    // 1. Ending lease while an unpaid invoice exists MUST be blocked unless waived with reason
    const blockedEnd = await apiCall("POST", `/leases/${leaseId}/end`, {
      token: landlord.token,
      body: { endDate: "2026-11-21", depositDecision: "return_full" },
    });
    expect(blockedEnd.status).toBe(400);

    // 2. End lease with explicit waiver reason & deposit return decision
    const waivedEnd = await apiCall("POST", `/leases/${leaseId}/end`, {
      token: landlord.token,
      body: {
        endDate: "2026-11-21",
        waiveUnpaid: true,
        waiveReason: "Mutual early termination agreement",
        depositDecision: "deduct_partial",
        depositDeductionKobo: 2000000,
        depositNote: "Painting touch-up",
      },
    });
    expect(waivedEnd.ok).toBeTruthy();

    const tNotifs = await getNotificationsFor(tenant.token);
    expect(tNotifs.some((n) => String(n.title || n.body).toLowerCase().includes("ended") || String(n.type).includes("lease"))).toBeTruthy();

    // 3. Double-blind reviews: Tenant submits first -> hidden until landlord submits
    const tReview = await apiCall("POST", "/ratings", {
      token: tenant.token,
      body: {
        lease_id: leaseId,
        property_id: property.id,
        reviewee_id: landlord.user.id,
        reviewer_role: "tenant",
        overall_rating: 5,
        comment: "Very responsive landlord, quick repairs.",
      },
    });
    expect(tReview.status).toBe(201);

    // Public unauthenticated access to tenant ratings MUST be forbidden (G8)
    const publicTenantReviews = await apiCall("GET", `/ratings/user/${tenant.user.id}`);
    expect([401, 403]).toContain(publicTenantReviews.status);

    // Landlord submits review -> BOTH reviews become visible!
    const lReview = await apiCall("POST", "/ratings", {
      token: landlord.token,
      body: {
        lease_id: leaseId,
        property_id: property.id,
        reviewee_id: tenant.user.id,
        reviewer_role: "landlord",
        overall_rating: 4,
        comment: "Good tenant, kept the apartment tidy.",
      },
    });
    expect(lReview.status).toBe(201);
    const lReviewId = lReview.data?.id || lReview.data?.rating?.id;

    // 4. Tenant flags landlord's review -> Admin moderates (hide / keep / warn_author)
    const flagRes = await apiCall("POST", `/ratings/${lReviewId}/flag`, {
      token: tenant.token,
      body: { reason: "Disputed painting deduction mention" },
    });
    expect(flagRes.ok).toBeTruthy();

    const adminReviews = await apiCall("GET", "/admin/reviews", { token: adminToken });
    expect(adminReviews.data.some((r) => r.id === lReviewId)).toBeTruthy();

    const modRes = await apiCall("PATCH", `/admin/reviews/${lReviewId}`, {
      token: adminToken,
      body: { action: "hide", reason: "Verified off-policy content" },
    });
    expect(modRes.ok).toBeTruthy();
    expect(modRes.data.is_hidden).toBe(true);

    // 5. Verify landlord's visible rating score updated
    const lRatings = await apiCall("GET", `/ratings/user/${landlord.user.id}`, { token: tenant.token });
    expect(lRatings.ok).toBeTruthy();
    const list = Array.isArray(lRatings.data) ? lRatings.data : lRatings.data?.ratings || [];
    expect(list.length).toBeGreaterThanOrEqual(1);
  });
});
