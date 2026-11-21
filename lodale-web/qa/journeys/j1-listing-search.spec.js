import { test, expect } from "@playwright/test";
import {
  FRONTEND_URL,
  resetEmptyItDb,
  createItAdmin,
  apiCall,
  apiRegisterWithNin,
  uiSignIn,
  uiAcceptFeeDisclosure,
  readOutboxEntries,
  triggerWorkerTick,
  getNotificationsFor,
  getIndicatorsFor,
} from "./helpers.js";

test.describe("J1: Listing, screening, admin approval, tenant search & saved-search alert", () => {
  test.beforeEach(() => {
    resetEmptyItDb();
    createItAdmin({ email: "admin1@lodale.test", password: "Password123!", firstName: "Ada", lastName: "Admin" });
  });

  test("landlord signs up with NIN, accepts fee disclaimer, publishes clean & flagged listings, admin approves flagged, tenant sees in search and receives saved-search alert", async ({ browser }) => {
    const landlordCtx = await browser.newContext();
    const tenantCtx = await browser.newContext();
    const adminCtx = await browser.newContext();

    const landlordPage = await landlordCtx.newPage();
    const tenantPage = await tenantCtx.newPage();
    const adminPage = await adminCtx.newPage();

    try {
      // 1. Landlord signs up through real UI with sandbox NIN
      await landlordPage.goto(`${FRONTEND_URL}/signup`, { waitUntil: "domcontentloaded" });
      await landlordPage.getByRole("button", { name: /Landlord/i }).first().click();
      await landlordPage.getByRole("button", { name: /Continue/i }).first().click();

      await landlordPage.fill('input[placeholder*="11"], input[maxlength="11"]', "12345678901");
      const cbs = landlordPage.locator('input[type="checkbox"]');
      const cbCount = await cbs.count();
      for (let i = 0; i < cbCount; i++) {
        if (!(await cbs.nth(i).isChecked())) await cbs.nth(i).check();
      }
      await landlordPage.getByRole("button", { name: /Verify NIN|Check NIN|Continue/i }).first().click();
      await expect(landlordPage.getByText(/Babajide Adeyemi/i)).toBeVisible({ timeout: 15000 });
      await landlordPage.getByRole("button", { name: /Yes, that's me|Confirm|Continue/i }).first().click();

      await landlordPage.fill('input[type="email"]', "landlord.j1@lodale.test");
      await landlordPage.fill('input[type="tel"], input[placeholder*="080"], input[placeholder*="phone" i]', "08031234567");
      await landlordPage.fill('input[type="password"]', "Landlord123!");
      await landlordPage.getByRole("button", { name: /Continue/i }).first().click();

      // Step 5 Details -> Finish
      await landlordPage.getByRole("button", { name: /Create Account|Finish|Continue/i }).first().click();
      await landlordPage.getByRole("button", { name: /Go to Dashboard|Continue/i }).first().click();

      // 2. Landlord MUST land on /fee-disclosure and accept 3% fee disclaimer
      await landlordPage.waitForURL(/\/fee-disclosure/, { timeout: 15000 });
      await expect(landlordPage.getByText(/3%/)).toBeVisible();
      await uiAcceptFeeDisclosure(landlordPage);
      await expect(landlordPage).toHaveURL(/\/dashboard\/landlord/);

      const landlordToken = await landlordPage.evaluate(() => window.sessionStorage.getItem("lodale_token"));
      expect(landlordToken).toBeTruthy();

      // 3. Tenant registers with sandbox NIN and creates a saved search for Lagos
      const tenantAuth = await apiRegisterWithNin({
        role: "tenant",
        nin: "22222222222",
        email: "tenant.j1@lodale.test",
        phone: "08032222222",
        password: "Tenant123!",
      });
      await uiSignIn(tenantPage, { email: "tenant.j1@lodale.test", password: "Tenant123!" });

      const saveSearchRes = await apiCall("POST", "/searches", {
        token: tenantAuth.token,
        body: {
          name: "Lagos Homes",
          filters: { city: "Lagos" },
          alertsEnabled: true,
          channels: ["in_app", "email"],
        },
      });
      expect(saveSearchRes.ok).toBeTruthy();

      // 4. Landlord adds a CLEAN property with a unit -> goes Live immediately
      const cleanPropRes = await apiCall("POST", "/properties", {
        token: landlordToken,
        body: {
          title: "Lekki Palms Court",
          property_type: "Apartment",
          address: "14 Admiralty Way, Lekki Phase 1",
          city: "Lagos",
          state: "Lagos",
          description: "Spacious modern 2-bedroom apartment with 24/7 power and treated water.",
          photos: [
            "https://example.com/p1.jpg",
            "https://example.com/p2.jpg",
            "https://example.com/p3.jpg",
          ],
          units: [
            {
              unit_name: "Flat 1A",
              bedrooms: 2,
              bathrooms: 2,
              rent_amount: 1200000,
              payment_plan: "annual",
              service_charge: 150000,
              caution_deposit: 100000,
            },
          ],
        },
      });
      expect(cleanPropRes.status).toBe(201);
      const cleanProp = cleanPropRes.data?.property || cleanPropRes.data;
      expect(["approved", "live", "active", "active_vacant"]).toContain(String(cleanProp.status).toLowerCase());

      // 5. Landlord adds a SUSPICIOUS property (extreme below-market rent / off-platform contact) -> Flagged for Admin
      const flaggedPropRes = await apiCall("POST", "/properties", {
        token: landlordToken,
        body: {
          title: "Super Cheap Cash Deal Call 08099999999",
          property_type: "Apartment",
          address: "22 Victoria Island",
          city: "Lagos",
          state: "Lagos",
          description: "Pay cash direct outside app whatsapp 08099999999 urgent",
          photos: ["https://example.com/s1.jpg"],
          units: [
            {
              unit_name: "Unit X",
              bedrooms: 3,
              bathrooms: 3,
              rent_amount: 5000,
              payment_plan: "annual",
            },
          ],
        },
      });
      expect(flaggedPropRes.status).toBe(201);
      const flaggedProp = flaggedPropRes.data?.property || flaggedPropRes.data;
      expect(["pending", "flagged", "under_review"]).toContain(String(flaggedProp.status).toLowerCase());

      // 6. Admin signs in at /login/admin and sees flagged listing indicator + approves it
      await uiSignIn(adminPage, { email: "admin1@lodale.test", password: "Password123!", admin: true });
      const adminToken = await adminPage.evaluate(() => window.sessionStorage.getItem("lodale_token"));
      const adminInd = await getIndicatorsFor(adminToken);
      expect(adminInd?.byRoute?.["/admin/listings"]?.count || 0).toBeGreaterThanOrEqual(1);

      const approveRes = await apiCall("PATCH", `/admin/properties/${flaggedProp.id}/status`, {
        token: adminToken,
        body: { status: "approved", reason: "Verified ownership documents" },
      });
      expect(approveRes.ok).toBeTruthy();

      // 7. Trigger worker tick for saved-search alert & verify tenant search UI + notification + outbox
      await triggerWorkerTick();
      await tenantPage.goto(`${FRONTEND_URL}/dashboard/tenant/search`, { waitUntil: "networkidle" });
      await expect(tenantPage.getByText("Lekki Palms Court")).toBeVisible({ timeout: 15000 });
      await expect(tenantPage.getByText("Super Cheap Cash Deal Call 08099999999")).toBeVisible({ timeout: 15000 });

      const tenantNotifs = await getNotificationsFor(tenantAuth.token);
      expect(tenantNotifs.some((n) => String(n.type || n.event_type).includes("saved_search"))).toBeTruthy();

      const outbox = readOutboxEntries();
      expect(outbox.some((e) => e.to === "tenant.j1@lodale.test" && String(e.type).includes("saved_search"))).toBeTruthy();
    } finally {
      await landlordCtx.close();
      await tenantCtx.close();
      await adminCtx.close();
    }
  });
});
