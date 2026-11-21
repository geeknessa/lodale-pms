import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "@playwright/test";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const SHOT_DIR = path.join(REPO_ROOT, "docs", "screenshots", "final");
const OUT_JSON = path.join(REPO_ROOT, "docs", "qa", "conformance-raw.json");

const PUBLIC_PAGES = [
  { id: "S1_explore", url: "/explore" },
  { id: "S2_login", url: "/login" },
  { id: "S3_admin_login", url: "/login/admin" },
  { id: "S4_signup", url: "/signup" },
  { id: "S5_forgot_password", url: "/forgot-password" },
  { id: "S6_verify", url: "/verify/INVALID-CODE" },
  { id: "S7_reset", url: "/reset" },
  { id: "S8_payments_callback", url: "/payments/callback" },
];

const ROLE_PAGES = {
  tenant: {
    loginUrl: "/login",
    email: "demo-tenant-babajide@lodale.demo",
    pages: [
      { id: "T1_home", url: "/dashboard/tenant/home" },
      { id: "T2_search", url: "/dashboard/tenant/search" },
      { id: "T3_applications", url: "/dashboard/tenant/applications" },
      { id: "T4_documents", url: "/dashboard/tenant/documents" },
      { id: "T5_maintenance", url: "/dashboard/tenant/maintenance" },
      { id: "T6_chat", url: "/dashboard/tenant/chat" },
      { id: "T7_receipts", url: "/dashboard/tenant/receipts" },
      { id: "T8_settings", url: "/dashboard/tenant/settings" },
      { id: "T9_profile", url: "/dashboard/tenant/profile" },
      { id: "T_notifications", url: "/dashboard/tenant/notifications" },
    ],
  },
  landlord: {
    loginUrl: "/login",
    email: "demo-landlord@lodale.demo",
    pages: [
      { id: "L1_home", url: "/dashboard/landlord/home" },
      { id: "L2_properties", url: "/dashboard/landlord/properties" },
      { id: "L3_tenants", url: "/dashboard/landlord/tenants" },
      { id: "L4_applications", url: "/dashboard/landlord/applications" },
      { id: "L5_maintenance", url: "/dashboard/landlord/maintenance" },
      { id: "L6_performance", url: "/dashboard/landlord/finance/performance" },
      { id: "L7_receipts", url: "/dashboard/landlord/finance/receipts" },
      { id: "L8_documents", url: "/dashboard/landlord/documents" },
      { id: "L9_managers", url: "/dashboard/landlord/managers" },
      { id: "L10_chat", url: "/dashboard/landlord/chat" },
      { id: "L11_settings", url: "/dashboard/landlord/settings" },
      { id: "L12_profile", url: "/dashboard/landlord/profile" },
      { id: "L_notifications", url: "/dashboard/landlord/notifications" },
    ],
  },
  manager: {
    loginUrl: "/login",
    email: "demo-manager@lodale.demo",
    pages: [
      { id: "M1_home", url: "/dashboard/manager/home" },
      { id: "M2_properties", url: "/dashboard/manager/properties" },
      { id: "M3_tenants", url: "/dashboard/manager/tenants" },
      { id: "M4_applications", url: "/dashboard/manager/applications" },
      { id: "M5_maintenance", url: "/dashboard/manager/maintenance" },
      { id: "M6_performance", url: "/dashboard/manager/finance/performance" },
      { id: "M6_receipts", url: "/dashboard/manager/finance/receipts" },
      { id: "M7_documents", url: "/dashboard/manager/documents" },
      { id: "M8_chat", url: "/dashboard/manager/chat" },
      { id: "M9_settings", url: "/dashboard/manager/settings" },
      { id: "M10_profile", url: "/dashboard/manager/profile" },
    ],
  },
  admin: {
    loginUrl: "/login/admin",
    email: "demo-admin@lodale.demo",
    pages: [
      { id: "A1_overview", url: "/admin/overview" },
      { id: "A2_users", url: "/admin/users" },
      { id: "A3_listings", url: "/admin/listings" },
      { id: "A4_reviews", url: "/admin/reviews" },
      { id: "A5_support", url: "/admin/support" },
      { id: "A6_payments", url: "/admin/payments" },
      { id: "A7_audit_log", url: "/admin/audit-log" },
      { id: "A8_settings", url: "/admin/settings" },
      { id: "A_profile", url: "/admin/profile" },
    ],
  },
};

async function visitAndCapture(page, id, url) {
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  const onConsole = (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  };
  const onPageError = (err) => pageErrors.push(err.message);
  const onResponse = (res) => {
    if (res.status() >= 400 && !res.url().includes("favicon")) {
      failedRequests.push(`${res.status()} ${res.request().method()} ${res.url()}`);
    }
  };

  page.on("console", onConsole);
  page.on("pageerror", onPageError);
  page.on("response", onResponse);

  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25000 });
  await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(450);

  const metrics = await page.evaluate(() => {
    const h1 = document.querySelector("h1")?.innerText?.trim() || "";
    const text = document.body?.innerText || "";
    const hasOverflow = document.documentElement.scrollWidth > window.innerWidth + 1;
    const brokenImages = Array.from(document.images).filter(
      (img) => !img.complete || img.naturalWidth === 0
    ).length;
    return {
      finalPath: window.location.pathname + window.location.search,
      h1,
      hasOverflow,
      brokenImages,
      hasNaN: /\bNaN\b/.test(text),
      hasUndefined: /\bundefined\b/.test(text),
      hasMockBadge: /MOCK data|Demo Tools|Demo accounts/i.test(text),
      hasRecordPayment: /Record payment/i.test(text),
      hasTakeATour: /Take a Tour/i.test(text),
    };
  });

  await page.screenshot({ path: path.join(SHOT_DIR, `${id}.png`), fullPage: false });

  page.off("console", onConsole);
  page.off("pageerror", onPageError);
  page.off("response", onResponse);

  return { id, url, ...metrics, consoleErrors, pageErrors, failedRequests };
}

test("Live conformance capture across all roles and pages on lodale_it", async ({ browser }) => {
  test.setTimeout(10 * 60 * 1000);
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });

  const results = [];

  // Public pages
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    for (const p of PUBLIC_PAGES) {
      results.push(await visitAndCapture(page, p.id, p.url));
    }
    await ctx.close();
  }

  // Role pages
  for (const [role, cfg] of Object.entries(ROLE_PAGES)) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();

    await page.goto(cfg.loginUrl, { waitUntil: "domcontentloaded" });
    await page.locator("#login-email").fill(cfg.email);
    await page.locator("#login-password").fill("Demo@1234");
    await page.locator("form button[type='submit']").click();

    if (role === "landlord") {
      await page.waitForURL(/\/(fee-disclosure|dashboard\/landlord)/, { timeout: 15000 });
      if (page.url().includes("/fee-disclosure")) {
        await page.waitForTimeout(400);
        await page.screenshot({ path: path.join(SHOT_DIR, "L0_fee_disclosure.png"), fullPage: false });
        results.push({
          id: "L0_fee_disclosure",
          url: "/fee-disclosure",
          finalPath: "/fee-disclosure",
          h1: (await page.locator("h1").first().innerText().catch(() => "")).trim(),
          hasOverflow: false,
          brokenImages: 0,
          consoleErrors: [],
          pageErrors: [],
          failedRequests: [],
        });
        await page.locator("#fee-disclosure-accept-checkbox").click();
        await page.getByTestId("fee-disclosure-accept-btn").click();
      }
      await page.waitForURL(/\/dashboard\/landlord/, { timeout: 15000 });
    } else if (role === "admin") {
      await page.waitForURL(/\/admin\/overview/, { timeout: 15000 });
    } else if (role === "manager") {
      await page.waitForURL(/\/dashboard\/manager/, { timeout: 15000 });
      await page.waitForTimeout(400);
      const chooseBtn = page.getByRole("button", { name: /Deji Adeyemi/i });
      if (await chooseBtn.isVisible().catch(() => false)) {
        await chooseBtn.click();
        await page.waitForTimeout(400);
      }
    } else {
      await page.waitForURL(/\/dashboard\/tenant/, { timeout: 15000 });
    }

    for (const p of cfg.pages) {
      results.push(await visitAndCapture(page, p.id, p.url));
    }

    await ctx.close();
  }

  fs.writeFileSync(OUT_JSON, JSON.stringify({ capturedAt: new Date().toISOString(), results }, null, 2));
});
