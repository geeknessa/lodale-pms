import { test, expect } from "@playwright/test";
import {
  FRONTEND_URL,
  resetEmptyItDb,
  apiCall,
  apiRegisterWithNin,
  readOutboxEntries,
} from "./helpers.js";

test.describe("J5: Manager invite, locked sign-up, property scope, decline, existing manager accept, 2-landlord selector, approvals & chat privacy", () => {
  test.beforeEach(() => {
    resetEmptyItDb();
  });

  test("enforces full manager onboarding, scope isolation, decline, multi-landlord X-Acting-For & private manager-tenant chat", async ({ browser }) => {
    const landlordA = await apiRegisterWithNin({
      role: "landlord",
      nin: "12345678901",
      email: "landlordA.j5@lodale.test",
      phone: "08035000001",
      password: "Password123!",
    });
    await apiCall("POST", "/fees/disclosure/accept", { token: landlordA.token, body: { accepted: true } });

    const landlordB = await apiRegisterWithNin({
      role: "landlord",
      nin: "33333333333",
      email: "landlordB.j5@lodale.test",
      phone: "08035000002",
      password: "Password123!",
    });
    await apiCall("POST", "/fees/disclosure/accept", { token: landlordB.token, body: { accepted: true } });

    const tenant = await apiRegisterWithNin({
      role: "tenant",
      nin: "22222222222",
      email: "tenant.j5@lodale.test",
      phone: "08035000003",
      password: "Password123!",
    });

    // Landlord A creates TWO properties (only Prop 1 will be assigned to Manager!)
    const p1Res = await apiCall("POST", "/properties", {
      token: landlordA.token,
      body: {
        title: "Assigned Estate A1",
        property_type: "Apartment",
        address: "1 Assigned Rd",
        city: "Lagos",
        state: "Lagos",
        description: "Assigned property for manager.",
        photos: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"],
        units: [{ unit_name: "U1", bedrooms: 2, bathrooms: 2, rent_amount: 900000, payment_plan: "annual" }],
      },
    });
    const p2Res = await apiCall("POST", "/properties", {
      token: landlordA.token,
      body: {
        title: "Private Estate A2",
        property_type: "Apartment",
        address: "2 Private Rd",
        city: "Lagos",
        state: "Lagos",
        description: "Unassigned private property.",
        photos: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"],
        units: [{ unit_name: "U2", bedrooms: 2, bathrooms: 2, rent_amount: 950000, payment_plan: "annual" }],
      },
    });
    const propA1 = p1Res.data?.property || p1Res.data;
    const propA2 = p2Res.data?.property || p2Res.data;

    // Landlord A invites Manager 1 for ONLY propA1
    await apiCall("POST", "/managers/invite", {
      token: landlordA.token,
      body: {
        name: "Chinedu Okeke",
        email: "mgr1.j5@lodale.test",
        phone: "08035000010",
        propertyIds: [propA1.id],
        permissions: { review_applications: true, decide_applications: false, manage_repairs: true },
        costLimitKobo: 5000000,
      },
    });
    const invite1Token = readOutboxEntries().find((e) => e.to === "mgr1.j5@lodale.test")?.metadata?.inviteToken;
    expect(invite1Token).toBeTruthy();

    // 1. Manager opens invite link in browser -> sees invite page & clicking Create Account lands on locked SignUp with email/phone pre-filled
    const mgrCtx = await browser.newContext();
    const mgrPage = await mgrCtx.newPage();
    try {
      await mgrPage.goto(`${FRONTEND_URL}/invite/${invite1Token}`, { waitUntil: "networkidle" });
      await expect(mgrPage.getByText(/Babajide Adeyemi/i).first()).toBeVisible({ timeout: 15000 });
      await mgrPage.getByRole("button", { name: /Accept & Create Account|Accept|Create account/i }).first().click();

      // Complete NIN step
      await mgrPage.fill('input[placeholder*="11"], input[maxlength="11"]', "44444444444");
      const cbs = mgrPage.locator('input[type="checkbox"]');
      for (let i = 0; i < (await cbs.count()); i++) {
        if (!(await cbs.nth(i).isChecked())) await cbs.nth(i).check();
      }
      await mgrPage.getByRole("button", { name: /Confirm NIN|Verify NIN|Check NIN|Continue/i }).first().click();
      await expect(mgrPage.getByText(/Chinedu Okeke/i)).toBeVisible({ timeout: 15000 });
      await mgrPage.getByRole("button", { name: /Yes, this is me|Yes, that's me|Confirm|Continue/i }).first().click();

      // Email & phone MUST be pre-filled and locked!
      const emailInput = mgrPage.locator('input[type="email"]');
      await expect(emailInput).toHaveValue("mgr1.j5@lodale.test");
      expect(await emailInput.isDisabled() || (await emailInput.getAttribute("readonly")) !== null).toBeTruthy();

      await mgrPage.fill('input[type="password"]', "Manager123!");
      await mgrPage.getByRole("button", { name: /Continue/i }).first().click();
      await mgrPage.getByRole("button", { name: /Create Account|Finish|Continue/i }).first().click();
      await mgrPage.getByRole("button", { name: /Go to Dashboard|Continue/i }).first().click();
      await mgrPage.waitForURL(/\/dashboard\/manager/, { timeout: 15000 });

      const mgrToken = await mgrPage.evaluate(() => window.sessionStorage.getItem("lodale_token"));
      expect(mgrToken).toBeTruthy();

      // 2. Manager on first load sees ONLY propA1, NOT propA2!
      const mgrPropsRes = await apiCall("GET", "/properties/landlord", {
        token: mgrToken,
        actingFor: landlordA.user.id,
      });
      const mgrProps = Array.isArray(mgrPropsRes.data) ? mgrPropsRes.data : mgrPropsRes.data?.properties || [];
      expect(mgrProps.some((p) => p.id === propA1.id)).toBeTruthy();
      expect(mgrProps.some((p) => p.id === propA2.id)).toBeFalsy();

      // 3. Decline link works for a second invited manager
      await apiCall("POST", "/managers/invite", {
        token: landlordA.token,
        body: {
          name: "Declining Manager",
          email: "decline.j5@lodale.test",
          phone: "08035000099",
          propertyIds: [propA1.id],
        },
      });
      const declineToken = readOutboxEntries().find((e) => e.to === "decline.j5@lodale.test")?.metadata?.inviteToken;
      const declineRes = await apiCall("POST", `/invites/${declineToken}/respond`, { body: { decision: "declined" } });
      expect(declineRes.ok).toBeTruthy();
      expect(declineRes.data.status).toBe("declined");

      // 4. Existing manager accepts Landlord B's invitation via sign-in
      const pBRes = await apiCall("POST", "/properties", {
        token: landlordB.token,
        body: {
          title: "Landlord B Villa",
          property_type: "House",
          address: "5 Banana Island",
          city: "Lagos",
          state: "Lagos",
          description: "Villa managed for Landlord B.",
          photos: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"],
          units: [{ unit_name: "Main", bedrooms: 4, bathrooms: 4, rent_amount: 4000000, payment_plan: "annual" }],
        },
      });
      const propB = pBRes.data?.property || pBRes.data;

      await apiCall("POST", "/managers/invite", {
        token: landlordB.token,
        body: {
          name: "Chinedu Okeke",
          email: "mgr1.j5@lodale.test",
          phone: "08035000010",
          propertyIds: [propB.id],
        },
      });
      const inviteBToken = readOutboxEntries()
        .filter((e) => e.to === "mgr1.j5@lodale.test")
        .pop()?.metadata?.inviteToken;
      const acceptB = await apiCall("POST", `/invites/${inviteBToken}/respond`, {
        token: mgrToken,
        body: { decision: "accepted" },
      });
      expect(acceptB.ok).toBeTruthy();

      // 5. Manager of 2 landlords MUST get 400 ACTING_FOR_REQUIRED when no X-Acting-For header is sent!
      const noHeader = await apiCall("GET", "/properties/landlord", { token: mgrToken });
      expect(noHeader.status).toBe(400);
      expect(noHeader.data.code).toBe("ACTING_FOR_REQUIRED");

      // With X-Acting-For Landlord B, sees only Landlord B's property
      const withB = await apiCall("GET", "/properties/landlord", { token: mgrToken, actingFor: landlordB.user.id });
      const bList = Array.isArray(withB.data) ? withB.data : withB.data?.properties || [];
      expect(bList.some((p) => p.id === propB.id)).toBeTruthy();
      expect(bList.some((p) => p.id === propA1.id)).toBeFalsy();

      // 6. Locked action -> approval request -> landlord decides
      const appReq = await apiCall("POST", "/manager/approvals", {
        token: mgrToken,
        actingFor: landlordA.user.id,
        body: { actionType: "decide_applications", title: "Approve applicant for Assigned Estate A1", amountKobo: 0 },
      });
      expect(appReq.status).toBe(201);
      const decide = await apiCall("PATCH", `/managers/approvals/${appReq.data.id}`, {
        token: landlordA.token,
        body: { decision: "granted" },
      });
      expect(decide.ok).toBeTruthy();

      // 7. Manager-tenant chat is PRIVATE from landlord!
      const mgrUserId = await mgrPage.evaluate(() => window.sessionStorage.getItem("db_user_id"));
      await apiCall("POST", "/chat", {
        token: tenant.token,
        body: { receiverId: mgrUserId, message: "Private question for manager about inspection" },
      });
      const landlordSnoop = await apiCall("GET", `/chat/thread/${mgrUserId}/${tenant.user.id}`, {
        token: landlordA.token,
      });
      expect(landlordSnoop.status).toBe(403);
    } finally {
      await mgrCtx.close();
    }
  });
});
