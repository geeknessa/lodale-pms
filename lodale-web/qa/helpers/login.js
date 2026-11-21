import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATE_DIR = path.resolve(__dirname, "../.auth");

export const ROLE_DEMO_BUTTON_TEXT = {
  landlord: "Landlord (Deji)",
  manager: "Manager (Chinedu)",
  tenant: "Tenant (Babajide)",
  admin: "Admin",
};

export const ROLE_LIVE_CREDENTIALS = {
  landlord: { url: "/login", email: "demo-landlord@lodale.demo", password: "Demo@1234" },
  manager: { url: "/login", email: "demo-manager@lodale.demo", password: "Demo@1234" },
  tenant: { url: "/login", email: "demo-tenant-babajide@lodale.demo", password: "Demo@1234" },
  admin: { url: "/login/admin", email: "demo-admin@lodale.demo", password: "Demo@1234" },
};

export const ROLE_LANDING_URL = {
  landlord: /\/dashboard\/landlord\/home/,
  manager: /\/dashboard\/manager/,
  tenant: /\/dashboard\/tenant\/home/,
  admin: /\/admin\/overview/,
};

export async function loginRoleAndSaveState(browser, role) {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  const statePath = path.join(STATE_DIR, `${role}.json`);

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const creds = ROLE_LIVE_CREDENTIALS[role];
  await page.goto(creds.url, { waitUntil: "domcontentloaded" });
  const demoBtn = page.getByRole("button", { name: /Demo accounts/i });
  if (await demoBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
    await demoBtn.click();
    await page.getByRole("button", { name: ROLE_DEMO_BUTTON_TEXT[role] }).click();
  } else {
    await page.locator("#login-email").fill(creds.email);
    await page.locator("#login-password").fill(creds.password);
    await page.locator("form button[type='submit']").click();
  }
  if (role === "landlord") {
    await page.waitForURL(/\/(fee-disclosure|dashboard\/landlord\/home)/, { timeout: 20000 });
    if (page.url().includes("/fee-disclosure")) {
      const cb = page.locator("#fee-disclosure-accept-checkbox");
      await cb.waitFor({ state: "visible", timeout: 10000 });
      await cb.click();
      await page.getByTestId("fee-disclosure-accept-btn").click();
    }
  }
  await page.waitForURL(ROLE_LANDING_URL[role], { timeout: 20000 });
  await page.waitForTimeout(400);

  // If manager lands on "Choose a landlord", select Deji Adeyemi so manager routes render
  if (role === "manager") {
    const chooseBtn = page.getByRole("button", { name: /Deji Adeyemi/i });
    if (await chooseBtn.isVisible().catch(() => false)) {
      await chooseBtn.click();
      await page.waitForTimeout(300);
    }
  }

  const storageState = await context.storageState();
  const sessionData = await page.evaluate(() => {
    const out = {};
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      out[k] = window.sessionStorage.getItem(k);
    }
    return out;
  });

  const tmpPath = `${statePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(
    tmpPath,
    JSON.stringify({ storageState, sessionData }, null, 2),
    "utf-8"
  );
  fs.renameSync(tmpPath, statePath);

  await context.close();
  return { statePath, storageState, sessionData };
}

export async function createAuthenticatedContext(browser, role, viewport = { width: 1440, height: 900 }) {
  if (role === "public") {
    return browser.newContext({ viewport });
  }
  const statePath = path.join(STATE_DIR, `${role}.json`);
  const saved = fs.existsSync(statePath)
    ? JSON.parse(fs.readFileSync(statePath, "utf-8"))
    : await loginRoleAndSaveState(browser, role);

  const context = await browser.newContext({
    storageState: saved.storageState,
    viewport,
  });

  await context.addInitScript((sessionMap) => {
    for (const [k, v] of Object.entries(sessionMap || {})) {
      window.sessionStorage.setItem(k, v);
    }
  }, saved.sessionData);

  return context;
}

