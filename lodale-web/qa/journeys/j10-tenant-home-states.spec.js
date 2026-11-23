import { execSync } from "node:child_process";
import { test, expect } from "@playwright/test";
import {
  BACKEND_DIR,
  FRONTEND_URL,
  resetEmptyItDb,
  createItAdmin,
  apiCall,
  apiRegisterWithNin,
  sendSignedPaystackWebhook,
  uiSignIn,
} from "./helpers.js";

function runItSql(sql) {
  execSync(
    `node -e "import('./src/config/env.js').then(async ()=>{ const u = new URL(process.env.DATABASE_URL); u.pathname = '/lodale_it'; process.env.DATABASE_URL = u.toString(); const { pool } = await import('./src/db/db.js'); await pool.query(process.env.IT_SQL); await pool.end(); })"`,
    {
      cwd: BACKEND_DIR,
      stdio: "pipe",
      env: { ...process.env, IT_SQL: sql },
    }
  );
}

test.describe("J10: Tenant Home balance states, Ready for move-in & starts in n days", () => {
  test.beforeEach(() => {
    resetEmptyItDb();
  });

  test("owed, zero-balance, overdue, and starts in n days states on live backend", async ({ page }) => {
    const landlord = await apiRegisterWithNin({
      role: "landlord",
      nin: "12345678901",
      email: "landlord.j10@lodale.test",
      phone: "08031000101",
      password: "Password123!",
    });
    await apiCall("POST", "/fees/disclosure/accept", { token: landlord.token, body: { accepted: true } });

    const tenant = await apiRegisterWithNin({
      role: "tenant",
      nin: "22222222222",
      email: "tenant.j10@example.com",
      phone: "08031000102",
      password: "Password123!",
    });

    const adminEmail = "admin.j10@lodale.test";
    const adminPassword = "AdminPassword123!";
    createItAdmin({ email: adminEmail, password: adminPassword });
    const adminLogin = await apiCall("POST", "/auth/admin/login", {
      body: { email: adminEmail, password: adminPassword },
    });

    const propRes = await apiCall("POST", "/properties", {
      token: landlord.token,
      body: {
        title: "PALM CITY",
        property_type: "single_house",
        address: "123 RALPH SHODIENDE STREET",
        city: "Abuja",
        state: "FCT",
        description: "Spacious detached residence in Central Business District.",
        photos: ["https://example.com/a.jpg", "https://example.com/b.jpg"],
        units: [
          {
            unit_name: "Main Unit",
            bedrooms: 3,
            bathrooms: 3,
            rent_amount: 1200000,
            payment_plan: "annual",
          },
        ],
      },
    });
    expect(propRes.status).toBe(201);
    const property = propRes.data.property || propRes.data;
    const unit = (propRes.data.units || property.units || [])[0];

    await apiCall("POST", `/admin/properties/${property.id}/review`, {
      token: adminLogin.data.token,
      body: { action: "approve", notes: "Verified for J10" },
    });

    const appRes = await apiCall("POST", "/applications", {
      token: tenant.token,
      body: {
        propertyId: property.id,
        unitId: unit.id,
        occupation: "Engineer",
        monthlyIncome: 500000,
        guarantorName: "Kemi",
        guarantorPhone: "08031000199",
        guarantorEmail: "kemi@lodale.test",
      },
    });
    expect(appRes.status).toBe(201);
    const appId = appRes.data.application.id;

    await apiCall("POST", `/applications/${appId}/approve`, {
      token: landlord.token,
      body: { annualRentKobo: 120000000, paymentPlan: "annual" },
    });
    await apiCall("POST", `/applications/${appId}/offer/accept`, { token: tenant.token });

    const leasesRes = await apiCall("GET", "/leases/me", { token: tenant.token });
    const lease = (Array.isArray(leasesRes.data) ? leasesRes.data : leasesRes.data?.leases || [])[0];
    expect(lease?.id).toBeTruthy();

    const futureDate = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    await apiCall("POST", `/leases/${lease.id}/revise`, {
      token: landlord.token,
      body: { startDate: futureDate, note: "Set move-in 5 days out" },
    });

    await apiCall("PATCH", `/leases/${lease.id}/sign`, {
      token: tenant.token,
      body: { typedName: "Tenant J10", acceptedDeclaration: true },
    });
    await apiCall("PATCH", `/leases/${lease.id}/sign`, {
      token: landlord.token,
      body: { typedName: "Landlord J10", acceptedDeclaration: true },
    });

    // State 1: Owed (Due in n days) + Ready for move-in + Your tenancy starts in 5 days
    await uiSignIn(page, { email: "tenant.j10@example.com", password: "Password123!" });
    await page.goto(`${FRONTEND_URL}/dashboard/tenant/home`);

    await expect(page.getByText(/Your tenancy starts in \d+ days?/i)).toBeVisible();
    await expect(page.getByText("Ready for move-in")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Palm City", exact: true })).toBeVisible();
    await expect(page.getByText("Single house")).toBeVisible();
    await expect(page.getByText(/Due in \d+ days?/i)).toBeVisible();
    await expect(page.getByRole("button", { name: "Breakdown" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Pay now" }).first()).toBeVisible();

    // State 2: Pay move-in invoice -> Zero balance ("All caught up", Breakdown hidden, "No upcoming rent" without "All caught up" repeated)
    const invList = await apiCall("GET", "/rent/invoices", { token: tenant.token });
    const invoices = Array.isArray(invList.data) ? invList.data : invList.data?.invoices || [];
    const moveInInv = invoices[0];
    const initPay = await apiCall("POST", "/payments/initialize", {
      token: tenant.token,
      body: { invoiceIds: [moveInInv.id] },
    });
    expect(initPay.status).toBe(201);
    await sendSignedPaystackWebhook({
      event: "charge.success",
      data: {
        reference: initPay.data.reference,
        amount: initPay.data.amountKobo,
        currency: "NGN",
        channel: "card",
        id: 99101010,
      },
    });

    await page.reload();
    await expect(page.getByText("All caught up")).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Breakdown" })).toHaveCount(0);
    await expect(page.getByText("No upcoming rent")).toBeVisible();
    await expect(page.getByText("Ready for move-in")).toBeVisible();

    // State 3: Overdue invoice -> Overdue banner + "Overdue by n days" + Pay now + Breakdown
    runItSql(
      `INSERT INTO rent_invoices (id, lease_id, tenancy_id, property_id, tenant_id, landlord_id, invoice_number, invoice_type, amount_kobo, amount, due_date, status)
       SELECT gen_random_uuid(), id, tenancy_id, property_id, tenant_id, landlord_id, 'INV-J10-OVERDUE', 'rent', 5000000, 50000, (CURRENT_DATE - INTERVAL '4 days')::date, 'overdue'
       FROM leases WHERE id = '${lease.id}'`
    );

    await page.reload();
    await expect(page.getByText(/^Overdue by \d+ days?$/i)).toBeVisible();
    await expect(page.getByRole("button", { name: "Breakdown" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Pay now" }).first()).toBeVisible();
  });
});
