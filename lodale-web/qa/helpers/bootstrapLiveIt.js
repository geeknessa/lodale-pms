import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  apiCall,
  apiRegisterWithNin,
  clearOutbox,
  createItAdmin,
  readOutboxEntries,
  resetEmptyItDb,
} from "../journeys/helpers.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const AUTH_DIR = path.resolve(__dirname, "../.auth");
export const CREDS_PATH = path.join(AUTH_DIR, "live-it-creds.json");

export const QA_PASSWORD = "QaLivePass#2026";

export const QA_ACCOUNTS = {
  admin: { url: "/login/admin", email: "qa.admin@example.com", password: QA_PASSWORD },
  landlord: { url: "/login", email: "qa.landlord@example.com", password: QA_PASSWORD, nin: "33333333333" },
  manager: { url: "/login", email: "qa.manager@example.com", password: QA_PASSWORD, nin: "44444444444" },
  tenant: { url: "/login", email: "qa.tenant@example.com", password: QA_PASSWORD, nin: "12345678901" },
};

async function acceptFeeForLandlord(token) {
  const disc = await apiCall("GET", "/fees/disclosure", { token });
  if (!disc.ok) throw new Error(`Fee disclosure fetch failed: ${JSON.stringify(disc.data)}`);
  const ack = await apiCall("POST", "/fees/disclosure/accept", {
    token,
    body: { version: disc.data.version, accepted: true },
  });
  if (!ack.ok) throw new Error(`Fee disclosure accept failed: ${JSON.stringify(ack.data)}`);
}

/**
 * Bootstraps an isolated, real API-backed dataset on an EMPTY `lodale_it` database
 * (zero demo accounts, zero seed scripts).
 */
export async function ensureLiveItBootstrapped({ force = false } = {}) {
  fs.mkdirSync(AUTH_DIR, { recursive: true });

  if (!force && fs.existsSync(CREDS_PATH)) {
    try {
      const existing = JSON.parse(fs.readFileSync(CREDS_PATH, "utf8"));
      const probe = await apiCall("POST", "/auth/login", {
        body: { email: QA_ACCOUNTS.landlord.email, password: QA_PASSWORD },
      });
      if (probe.ok && existing?.landlordName) {
        return existing;
      }
    } catch {
      // fall through to fresh bootstrap
    }
  }

  // Clear cached Playwright auth files whenever we reset the DB
  for (const r of ["landlord", "manager", "tenant", "admin"]) {
    const p = path.join(AUTH_DIR, `${r}.json`);
    if (fs.existsSync(p)) fs.rmSync(p, { force: true });
  }

  resetEmptyItDb();
  clearOutbox();

  // 1. Create real admin via CLI
  createItAdmin({
    email: QA_ACCOUNTS.admin.email,
    password: QA_PASSWORD,
    firstName: "QA",
    lastName: "Admin",
  });

  // 2. Register real verified landlord via NIN lookup + /api/auth/register
  const landlordAuth = await apiRegisterWithNin({
    role: "landlord",
    nin: QA_ACCOUNTS.landlord.nin,
    email: QA_ACCOUNTS.landlord.email,
    phone: "+2348011110001",
    password: QA_PASSWORD,
  });
  const landlordToken = landlordAuth.token;
  const landlordName = `${landlordAuth.user.first_name} ${landlordAuth.user.last_name}`.trim();
  await acceptFeeForLandlord(landlordToken);

  // 3. Create & screen a real property
  const propRes = await apiCall("POST", "/properties", {
    token: landlordToken,
    body: {
      title: "Katampe QA Terrace",
      description: "Three-bedroom modern terrace verified for integration QA.",
      address_line1: "22 Katampe Crescent",
      city: "Abuja",
      state: "FCT",
      lga: "Bwari",
      area: "Katampe",
      property_type: "apartment",
      rent_amount: 1200000,
      units: [
        {
          unit_name: "Unit A1",
          bedrooms: 3,
          bathrooms: 3,
          rent_amount: 1200000,
          payment_plan: "annual",
        },
      ],
    },
  });
  if (!propRes.ok) {
    throw new Error(`Property create failed (${propRes.status}): ${JSON.stringify(propRes.data)}`);
  }
  const propertyId = propRes.data.property?.id || propRes.data.id;
  await apiCall("POST", `/properties/${propertyId}/screen`, { token: landlordToken, body: {} });

  // Ensure property is live (admin approve if screening placed it in review)
  const adminLogin = await apiCall("POST", "/auth/login", {
    body: { email: QA_ACCOUNTS.admin.email, password: QA_PASSWORD },
  });
  if (adminLogin.ok) {
    await apiCall("PATCH", `/admin/properties/${propertyId}/status`, {
      token: adminLogin.data.token,
      body: { status: "approved" },
    });
  }

  // 4. Invite manager & complete manager registration via real invite token
  const invRes = await apiCall("POST", "/managers/invite", {
    token: landlordToken,
    body: {
      name: "QA Manager",
      email: QA_ACCOUNTS.manager.email,
      phone: "+2348011110002",
      propertyIds: [propertyId],
      permissions: {
        edit_properties: true,
        publish_listings: true,
        review_applications: true,
        decide_applications: false,
        manage_repairs: true,
        manage_invoices: true,
        view_financials: true,
        create_leases: true,
        sign_leases: false,
        manage_tenancies: false,
      },
      exclusive: false,
    },
  });
  if (!invRes.ok) {
    throw new Error(`Manager invite failed (${invRes.status}): ${JSON.stringify(invRes.data)}`);
  }

  const outbox = readOutboxEntries();
  const mgrInviteEntry = [...outbox].reverse().find((e) => e.type === "manager_invite");
  const inviteToken = mgrInviteEntry?.metadata?.inviteToken || invRes.data.inviteToken;
  if (!inviteToken) {
    throw new Error("Manager invite token was not found in outbox.");
  }

  await apiRegisterWithNin({
    role: "manager",
    nin: QA_ACCOUNTS.manager.nin,
    email: QA_ACCOUNTS.manager.email,
    phone: "+2348011110002",
    password: QA_PASSWORD,
    inviteToken,
  });

  // 5. Register real verified tenant, apply, approve, and sign lease so every dashboard has live data
  const tenantAuth = await apiRegisterWithNin({
    role: "tenant",
    nin: QA_ACCOUNTS.tenant.nin,
    email: QA_ACCOUNTS.tenant.email,
    phone: "+2348011110003",
    password: QA_PASSWORD,
  });
  const tenantToken = tenantAuth.token;

  const appRes = await apiCall("POST", "/applications", {
    token: tenantToken,
    body: {
      propertyId,
      notes: "QA integration applicant ready to move in.",
      occupation: "Software Engineer",
      monthlyIncome: 900000,
      guarantorName: "Grace Okafor",
      guarantorEmail: "guarantor.qa@example.com",
      guarantorPhone: "+2348011110099",
    },
  });
  if (appRes.ok) {
    const appId = appRes.data.application?.id || appRes.data.id;
    const appr = await apiCall("PATCH", `/applications/${appId}/status`, {
      token: landlordToken,
      body: { status: "approved" },
    });
    const leaseId = appr.data?.draftLeaseId;
    if (leaseId) {
      await apiCall("PATCH", `/leases/${leaseId}/sign`, { token: tenantToken, body: {} });
      await apiCall("PATCH", `/leases/${leaseId}/sign`, { token: landlordToken, body: {} });
    }
  }

  const state = {
    createdAt: new Date().toISOString(),
    landlordName,
    landlordId: landlordAuth.user.id,
    propertyId,
    accounts: QA_ACCOUNTS,
  };
  fs.writeFileSync(CREDS_PATH, JSON.stringify(state, null, 2), "utf8");
  return state;
}
