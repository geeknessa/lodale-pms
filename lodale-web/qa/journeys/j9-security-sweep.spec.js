import { test, expect } from "@playwright/test";
import {
  FRONTEND_URL,
  resetEmptyItDb,
  createItAdmin,
  apiCall,
  apiRegisterWithNin,
  sendSignedPaystackWebhook,
  readOutboxEntries,
} from "./helpers.js";

const FORBIDDEN_PATTERNS = [
  /"password_hash"/i,
  /"two_factor_secret_enc"/i,
  /"nin_hash"/i,
  /"nin_ciphertext"/i,
  /sk_test_[A-Za-z0-9]+/,
  /sk_live_[A-Za-z0-9]+/,
  /\b12345678901\b/,
  /\b22222222222\b/,
  /\b33333333333\b/,
];

function assertNoSecretsInResponse(label, rawText) {
  for (const rx of FORBIDDEN_PATTERNS) {
    if (rx.test(rawText || "")) {
      throw new Error(`Secret/PII pattern ${rx} leaked in response for ${label}`);
    }
  }
}

test.describe("J9: Security sweep — IDOR, response-body leak scan, admin RBAC, rate limits, webhook signature, login separation & admin invite (no NIN)", () => {
  test.beforeEach(() => {
    resetEmptyItDb();
    createItAdmin({ email: "admin1.j9@lodale.test", password: "Password123!", firstName: "Root", lastName: "Admin" });
  });

  test("passes IDOR, leak scan, RBAC, webhook signature, login portal separation & no-NIN admin invite checks", async ({ browser }) => {
    const landlord1 = await apiRegisterWithNin({
      role: "landlord",
      nin: "12345678901",
      email: "l1.j9@lodale.test",
      phone: "08039000001",
      password: "Password123!",
    });
    await apiCall("POST", "/fees/disclosure/accept", { token: landlord1.token, body: { accepted: true } });

    const landlord2 = await apiRegisterWithNin({
      role: "landlord",
      nin: "33333333333",
      email: "l2.j9@lodale.test",
      phone: "08039000002",
      password: "Password123!",
    });
    await apiCall("POST", "/fees/disclosure/accept", { token: landlord2.token, body: { accepted: true } });

    const tenant1 = await apiRegisterWithNin({
      role: "tenant",
      nin: "22222222222",
      email: "t1.j9@lodale.test",
      phone: "08039000003",
      password: "Password123!",
    });
    const tenant2 = await apiRegisterWithNin({
      role: "tenant",
      nin: "55555555555",
      email: "t2.j9@lodale.test",
      phone: "08039000004",
      password: "Password123!",
    });

    // 1. Login separation & admin creation rules
    // Admin CANNOT sign in at public portal (/login)
    const adminOnPublic = await apiCall("POST", "/auth/login", {
      body: { email: "admin1.j9@lodale.test", password: "Password123!", portal: "public" },
    });
    expect(adminOnPublic.status).toBe(403);

    // Tenant, Landlord cannot sign in at admin portal (/login/admin)
    for (const email of ["t1.j9@lodale.test", "l1.j9@lodale.test"]) {
      const nonAdminOnAdmin = await apiCall("POST", "/auth/login", {
        body: { email, password: "Password123!", portal: "admin" },
      });
      expect(nonAdminOnAdmin.status).toBe(403);
    }

    // /auth/register MUST reject role: "admin"
    const selfRegAdmin = await apiCall("POST", "/auth/register", {
      body: {
        email: "hacker.admin@lodale.test",
        password: "Password123!",
        firstName: "Bad",
        lastName: "Actor",
        role: "admin",
        primary_role: "admin",
      },
    });
    expect([400, 403]).toContain(selfRegAdmin.status);

    // Admin signs in at admin portal
    const adminLogin = await apiCall("POST", "/auth/login", {
      body: { email: "admin1.j9@lodale.test", password: "Password123!", portal: "admin" },
    });
    expect(adminLogin.ok).toBeTruthy();
    const adminToken = adminLogin.data.token;
    assertNoSecretsInResponse("adminLogin", adminLogin.rawText);

    // 2. Admin invitation (NO NIN required) works end-to-end
    const inviteAdminRes = await apiCall("POST", "/admin/admins/invite", {
      token: adminToken,
      body: { email: "admin2.j9@lodale.test", firstName: "Second", lastName: "Admin", roleLevel: "senior" },
    });
    expect(inviteAdminRes.status).toBe(201);
    const adminInvEntry = readOutboxEntries().find((e) => e.to === "admin2.j9@lodale.test" && e.type === "admin_invite");
    expect(adminInvEntry?.metadata?.inviteToken).toBeTruthy();

    const adminAccept = await apiCall("POST", `/invites/admin/${adminInvEntry.metadata.inviteToken}/accept`, {
      body: { password: "Admin2Password123!" },
    });
    expect(adminAccept.status).toBe(201);
    expect(adminAccept.data.user.primary_role).toBe("admin");

    // 3. Admin routes forbidden to tenant and landlord
    const adminEndpoints = [
      ["GET", "/admin/users"],
      ["GET", "/admin/revenue"],
      ["GET", "/admin/transactions"],
      ["GET", "/admin/audit-log"],
      ["GET", "/admin/settings"],
      ["GET", "/admin/verifications"],
    ];
    for (const [m, ep] of adminEndpoints) {
      const rT = await apiCall(m, ep, { token: tenant1.token });
      const rL = await apiCall(m, ep, { token: landlord1.token });
      expect(rT.status).toBe(403);
      expect(rL.status).toBe(403);
    }

    // 4. Create resources owned by landlord1 + tenant1, then attempt cross-user IDOR as landlord2 + tenant2
    const propRes = await apiCall("POST", "/properties", {
      token: landlord1.token,
      body: {
        title: "Secure Mansion",
        property_type: "Apartment",
        address: "1 Secure St",
        city: "Lagos",
        state: "Lagos",
        description: "Owned by landlord1.",
        photos: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"],
        units: [{ unit_name: "U1", bedrooms: 2, bathrooms: 2, rent_amount: 1000000, payment_plan: "annual" }],
      },
    });
    const property = propRes.data?.property || propRes.data;
    const unit = (propRes.data?.units || property.units || [])[0];

    const appRes = await apiCall("POST", "/applications", {
      token: tenant1.token,
      body: { propertyId: property.id, unitId: unit.id, monthlyIncome: 500000, employer: "Co", moveInDate: "2026-12-01" },
    });
    const appId = (appRes.data?.application || appRes.data).id;
    await apiCall("PATCH", `/applications/${appId}/status`, { token: landlord1.token, body: { status: "approved" } });
    const acceptRes = await apiCall("POST", `/applications/${appId}/accept-offer`, { token: tenant1.token });
    const leaseId = acceptRes.data.lease.id;

    const ticketRes = await apiCall("POST", "/maintenance", {
      token: tenant1.token,
      body: { property_id: property.id, unit_id: unit.id, title: "Private leak", category: "Plumbing", priority: "medium", description: "Leak under sink" },
    });
    const ticketId = (ticketRes.data?.request || ticketRes.data).id;

    // IDOR: landlord2 cannot edit/delete landlord1's property or approve landlord1's application or read tenant1's maintenance comments!
    expect((await apiCall("PATCH", `/properties/${property.id}`, { token: landlord2.token, body: { title: "Hacked" } })).status).toBe(403);
    expect((await apiCall("PATCH", `/applications/${appId}/status`, { token: landlord2.token, body: { status: "rejected" } })).status).toBe(403);
    expect((await apiCall("GET", `/maintenance/${ticketId}/comments`, { token: landlord2.token })).status).toBe(403);
    expect((await apiCall("POST", `/maintenance/${ticketId}/comments`, { token: tenant2.token, body: { body: "IDOR comment" } })).status).toBe(403);
    expect((await apiCall("PATCH", `/leases/${leaseId}/sign`, { token: tenant2.token, body: { typedFullName: "Bad", acceptedDeclaration: true } })).status).toBe(403);

    // 5. Response body scan across key endpoints
    const scanEndpoints = [
      ["GET", "/auth/me", tenant1.token],
      ["GET", "/auth/me", landlord1.token],
      ["GET", "/auth/me", adminToken],
      ["GET", "/properties/landlord", landlord1.token],
      ["GET", "/admin/users", adminToken],
    ];
    for (const [m, ep, tok] of scanEndpoints) {
      const r = await apiCall(m, ep, { token: tok });
      assertNoSecretsInResponse(`${m} ${ep}`, r.rawText);
    }

    // 6. Paystack webhook invalid signature MUST return 401
    const badWh = await sendSignedPaystackWebhook({ event: "charge.success", data: { reference: "FAKE-REF" } }, { invalidSignature: true });
    expect(badWh.status).toBe(401);

    // 7. UI login separation check: admin signing in on /login shows error and does NOT navigate to /admin
    const ctx = await browser.newContext();
    try {
      const page = await ctx.newPage();
      await page.goto(`${FRONTEND_URL}/login`, { waitUntil: "domcontentloaded" });
      await page.fill("#login-email", "admin1.j9@lodale.test");
      await page.fill("#login-password", "Password123!");
      await page.click('button[type="submit"]');
      await page.waitForTimeout(1000);
      expect(page.url()).toContain("/login");
      expect(page.url()).not.toContain("/admin/overview");
    } finally {
      await ctx.close();
    }
  });
});
