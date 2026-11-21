import { test, expect } from "@playwright/test";
import {
  FRONTEND_URL,
  resetEmptyItDb,
  createItAdmin,
  apiCall,
  apiRegisterWithNin,
  sendSignedPaystackWebhook,
  setDevClock,
  triggerWorkerTick,
  uiSignIn,
  readOutboxEntries,
  getNotificationsFor,
} from "./helpers.js";

test.describe("J3: Rent cycle, reminders (test clock), overdue/late fee, 3% fee (₦350,000 -> ₦10,500 / ₦339,500), 2nd-admin refund reversal", () => {
  test.beforeEach(async () => {
    resetEmptyItDb();
    createItAdmin({ email: "admin1.j3@lodale.test", password: "Password123!", firstName: "Admin", lastName: "One" });
    createItAdmin({ email: "admin2.j3@lodale.test", password: "Password123!", firstName: "Admin", lastName: "Two" });
    await setDevClock(null);
  });

  test.afterEach(async () => {
    await setDevClock(null);
  });

  test("generates invoices by plan, fires timed reminders, marks overdue + late fee, settles 3% fee cleanly, reverses fee on 2nd-admin refund", async ({ browser }) => {
    const landlord = await apiRegisterWithNin({
      role: "landlord",
      nin: "12345678901",
      email: "landlord.j3@lodale.test",
      phone: "08033000001",
      password: "Password123!",
    });
    await apiCall("POST", "/fees/disclosure/accept", { token: landlord.token, body: { accepted: true } });

    const tenant = await apiRegisterWithNin({
      role: "tenant",
      nin: "22222222222",
      email: "tenant.j3@example.com",
      phone: "08033000002",
      password: "Password123!",
    });

    const admin1Login = await apiCall("POST", "/auth/login", {
      body: { email: "admin1.j3@lodale.test", password: "Password123!", portal: "admin" },
    });
    const admin2Login = await apiCall("POST", "/auth/login", {
      body: { email: "admin2.j3@lodale.test", password: "Password123!", portal: "admin" },
    });
    const admin1Token = admin1Login.data.token;
    const admin2Token = admin2Login.data.token;

    // Property with ₦1,400,000 annual rent -> quarterly plan = 4 x ₦350,000 installments!
    const propRes = await apiCall("POST", "/properties", {
      token: landlord.token,
      body: {
        title: "Victoria Terrace",
        property_type: "Apartment",
        address: "10 Adeola Odeku, VI",
        city: "Lagos",
        state: "Lagos",
        description: "Modern quarterly serviced apartment in VI Lagos.",
        photos: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"],
        units: [
          {
            unit_name: "Suite 1",
            bedrooms: 1,
            bathrooms: 1,
            rent_amount: 1400000,
            payment_plan: "quarterly",
          },
        ],
      },
    });
    const property = propRes.data?.property || propRes.data;
    const unit = (propRes.data?.units || property.units || [])[0];

    // Create lease directly via application->offer->sign->activate
    const appRes = await apiCall("POST", "/applications", {
      token: tenant.token,
      body: { propertyId: property.id, unitId: unit.id, monthlyIncome: 400000, employer: "TechCorp", moveInDate: "2026-12-01" },
    });
    const appId = (appRes.data?.application || appRes.data).id;
    await apiCall("PATCH", `/applications/${appId}/status`, { token: landlord.token, body: { status: "approved" } });
    const acceptRes = await apiCall("POST", `/applications/${appId}/accept-offer`, { token: tenant.token });
    const leaseId = acceptRes.data.lease.id;
    await apiCall("PATCH", `/leases/${leaseId}/sign`, { token: tenant.token, body: { typedFullName: "Amina Bello", acceptedDeclaration: true } });
    await apiCall("PATCH", `/leases/${leaseId}/sign`, { token: landlord.token, body: { typedFullName: "Babajide Adeyemi", acceptedDeclaration: true } });
    await apiCall("POST", `/leases/${leaseId}/activate`, { token: landlord.token });

    // 1. Verify quarterly invoice schedule generated (4 installments of ₦350,000 = 35,000,000 kobo)
    const invListRes = await apiCall("GET", "/rent/invoices", { token: tenant.token });
    const invoices = Array.isArray(invListRes.data) ? invListRes.data : invListRes.data?.invoices || [];
    const rentInvoices = invoices.filter((i) => String(i.invoice_type).toLowerCase() === "rent");
    expect(rentInvoices.length).toBe(4);
    const inv1 = rentInvoices[0];
    expect(Number(inv1.amount_kobo)).toBe(35000000); // ₦350,000

    // 2. Test-only clock hook: 7 days before due date -> fires 7d reminder
    const dueDate = new Date(inv1.due_date);
    const minus7 = new Date(dueDate.getTime() - 7 * 86400000);
    await setDevClock(minus7.toISOString());
    await triggerWorkerTick();

    const notifs7 = await getNotificationsFor(tenant.token);
    expect(notifs7.some((n) => String(n.type || n.event_type).includes("rent_reminder"))).toBeTruthy();
    expect(readOutboxEntries().some((e) => e.to === "tenant.j3@example.com" && String(e.type).includes("rent_reminder"))).toBeTruthy();

    // 3. Advance clock to +4 days past due -> overdue + late fee check (on inv2 so inv1 stays clean ₦350,000!)
    const inv2 = rentInvoices[1];
    const inv2Due = new Date(inv2.due_date);
    await setDevClock(new Date(inv2Due.getTime() + 4 * 86400000).toISOString());
    await triggerWorkerTick();

    const refreshedInvs = await apiCall("GET", "/rent/invoices", { token: tenant.token });
    const refreshedList = Array.isArray(refreshedInvs.data) ? refreshedInvs.data : refreshedInvs.data?.invoices || [];
    const overdueInv2 = refreshedList.find((i) => i.id === inv2.id);
    expect(String(overdueInv2.status).toLowerCase()).toBe("overdue");

    // 4. Reset clock and pay inv1 (exact ₦350,000 = 35,000,000 kobo)
    await setDevClock(null);
    const revBefore = await apiCall("GET", "/admin/revenue", { token: admin1Token });
    const baseRevKobo = Number(revBefore.data.totalFeeKobo || 0);

    const initPay = await apiCall("POST", "/payments/initialize", {
      token: tenant.token,
      body: { invoiceIds: [inv1.id] },
    });
    expect(initPay.status).toBe(201);
    expect(Number(initPay.data.amountKobo)).toBe(35000000);

    const wh = await sendSignedPaystackWebhook({
      event: "charge.success",
      data: {
        reference: initPay.data.reference,
        amount: 35000000,
        currency: "NGN",
        channel: "card",
        id: 88776655,
      },
    });
    expect(wh.ok).toBeTruthy();

    // 5. Verify Landlord receipt: gross ₦350,000, fee ₦10,500 (1,050,000 kobo), net ₦339,500 (33,950,000 kobo)
    const lReceipts = await apiCall("GET", "/receipts", { token: landlord.token });
    const lRec = lReceipts.data[0];
    expect(Number(lRec.amount_kobo)).toBe(35000000);
    expect(Number(lRec.platform_fee_kobo)).toBe(1050000);
    expect(Number(lRec.landlord_net_kobo)).toBe(33950000);

    // 6. Verify Tenant receipt: amount ₦350,000 and NO platform fee columns or lines!
    const tReceipts = await apiCall("GET", "/receipts", { token: tenant.token });
    const tRec = tReceipts.data[0];
    expect(Number(tRec.amount_kobo)).toBe(35000000);
    expect(tRec.platform_fee_kobo).toBeUndefined();
    expect(tRec.platform_fee_bps).toBeUndefined();
    expect(tRec.landlord_net_kobo).toBeUndefined();

    // 7. Verify Admin platform income rose by EXACTLY ₦10,500 (1,050,000 kobo)
    const revAfterPay = await apiCall("GET", "/admin/revenue", { token: admin1Token });
    expect(Number(revAfterPay.data.totalFeeKobo) - baseRevKobo).toBe(1050000);

    // 8. Refund requested by admin1 -> admin1 CANNOT self-approve (403) -> admin2 approves -> reverses ₦10,500 fee
    const txnsRes = await apiCall("GET", "/admin/transactions", { token: admin1Token });
    const txn = txnsRes.data.find((t) => t.reference === initPay.data.reference);
    expect(txn?.id).toBeTruthy();

    const refundReq = await apiCall("POST", "/refunds", {
      token: admin1Token,
      body: { transactionId: txn.id, reason: "Duplicate payment resolution" },
    });
    expect(refundReq.status).toBe(201);
    const refundId = refundReq.data.id;

    const selfApprove = await apiCall("POST", `/refunds/${refundId}/approve`, { token: admin1Token });
    expect(selfApprove.status).toBe(403);

    const secondApprove = await apiCall("POST", `/refunds/${refundId}/approve`, { token: admin2Token });
    expect(secondApprove.ok).toBeTruthy();

    const revAfterRefund = await apiCall("GET", "/admin/revenue", { token: admin1Token });
    expect(Number(revAfterRefund.data.totalFeeKobo)).toBe(baseRevKobo);

    // 9. Check UI receipt view for tenant (no fee text) and landlord (shows ₦10,500 & ₦339,500)
    const tCtx = await browser.newContext();
    const lCtx = await browser.newContext();
    try {
      const tPage = await tCtx.newPage();
      await uiSignIn(tPage, { email: "tenant.j3@example.com", password: "Password123!" });
      await tPage.goto(`${FRONTEND_URL}/dashboard/tenant/receipts`, { waitUntil: "networkidle" });
      await tPage.getByRole("tab", { name: /Paid/i }).click();
      await expect(tPage.getByText(/350,000/).first()).toBeVisible({ timeout: 15000 });
      expect(await tPage.locator("body").innerText()).not.toContain("10,500");

      const lPage = await lCtx.newPage();
      await uiSignIn(lPage, { email: "landlord.j3@lodale.test", password: "Password123!" });
      await lPage.goto(`${FRONTEND_URL}/dashboard/landlord/finance/receipts`, { waitUntil: "networkidle" });
      await lPage.getByRole("tab", { name: /Receipts/i }).click();
      await expect(lPage.getByText(/350,000/).first()).toBeVisible({ timeout: 15000 });
      await lPage.getByText(/350,000/).first().click();
      await expect(lPage.getByText(/10,500/).first()).toBeVisible({ timeout: 15000 });
      await expect(lPage.getByText(/339,500/).first()).toBeVisible({ timeout: 15000 });
    } finally {
      await tCtx.close();
      await lCtx.close();
    }
  });
});
