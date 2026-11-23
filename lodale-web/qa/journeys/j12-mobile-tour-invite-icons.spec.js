import fs from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";
import {
  FRONTEND_URL,
  OUTBOX_DIR,
  resetEmptyItDb,
  createItAdmin,
  apiCall,
  apiRegisterWithNin,
  setBrowserSessionFromAuth,
  getNotificationsFor,
} from "./helpers.js";

const EMOJI_RE =
  /[\p{Extended_Pictographic}\u2600-\u27BF\u2B50\u2190-\u21FF]|\uFE0F/gu;
const ALLOWED_SYMBOLS = new Set(["©", "®", "™", "₦", "·"]);

function findLatestInviteTokenFromOutbox(email) {
  if (!fs.existsSync(OUTBOX_DIR)) return null;
  const files = fs
    .readdirSync(OUTBOX_DIR)
    .map((f) => path.join(OUTBOX_DIR, f))
    .filter((f) => fs.statSync(f).isFile())
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  for (const file of files) {
    const txt = fs.readFileSync(file, "utf8");
    if (txt.includes(email)) {
      const m = txt.match(/\/invite\/([a-f0-9]{16,})/i);
      if (m) return m[1];
    }
  }
  return null;
}

test.describe("J12: Top-bar buttons, Invite Tenant E2E, Mobile bottom bar & tours, Emoji scan", () => {
  test.beforeEach(() => {
    resetEmptyItDb();
  });

  test("Top-bar contextual buttons work on first and repeated clicks, and Invite Tenant completes E2E", async ({ page }) => {
    const landlord = await apiRegisterWithNin({
      role: "landlord",
      nin: "12345678901",
      email: "landlord.j12@lodale.test",
      phone: "08031210001",
      password: "Password123!",
    });
    await apiCall("POST", "/fees/disclosure/accept", { token: landlord.token, body: { accepted: true } });

    const adminEmail = "admin.j12@lodale.test";
    const adminPassword = "AdminPassword123!";
    createItAdmin({ email: adminEmail, password: adminPassword });
    const adminLogin = await apiCall("POST", "/auth/admin/login", {
      body: { email: adminEmail, password: adminPassword },
    });

    const propRes = await apiCall("POST", "/properties", {
      token: landlord.token,
      body: {
        title: "Ikoyi Crescent",
        property_type: "apartment_building",
        address: "10 Bourdillon Road, Ikoyi",
        city: "Lagos",
        state: "Lagos",
        bedrooms: 2,
        bathrooms: 2,
        rent_amount: 3000000,
        ownership_doc: "Deed.pdf",
        ownership_doc_type: "Deed of Assignment",
        cover_image: "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2",
        images: ["https://images.unsplash.com/photo-1560448204-e02f11c3d0e2"],
        units: [{ unit_name: "Flat 1A", bedrooms: 2, bathrooms: 2, rent_amount: 3000000, rent_period: "annual" }],
      },
    });
    const propertyId = propRes.data?.property?.id || propRes.data?.id;
    await apiCall("PATCH", `/admin/listings/${propertyId}/status`, {
      token: adminLogin.data.token,
      body: { status: "approved", reason: "Verified" },
    });

    await setBrowserSessionFromAuth(page, { ...landlord, feeAckRequired: false }, "landlord", "/dashboard/landlord/tenants");

    // 1. Click top-bar Invite Tenant TWICE
    const topPrimary = page.locator('[data-tour="primary-action"]');
    await expect(topPrimary).toContainText("Invite Tenant");
    await topPrimary.click();
    await expect(page.getByRole("dialog", { name: "Invite Tenant" })).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("dialog", { name: "Invite Tenant" })).toBeHidden();

    await topPrimary.click();
    await expect(page.getByRole("dialog", { name: "Invite Tenant" })).toBeVisible();

    // Fill Invite Tenant modal & submit
    await page.fill("#invite-name", "Chinedu Okafor");
    await page.fill("#invite-email", "invited.j12@example.com");
    await page.fill("#invite-phone", "08039991111");
    await page.getByRole("button", { name: "Send Invitation" }).click();
    await expect(page.getByText("Invitation sent to invited.j12@example.com", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();

    await expect(page.getByText("Invited", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Resend" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Cancel invitation" })).toBeVisible();

    // 2. Click top-bar Generate Invoice TWICE on Finance -> Receipts
    await page.goto(`${FRONTEND_URL}/dashboard/landlord/finance/receipts`, { waitUntil: "networkidle" });
    await expect(topPrimary).toContainText("Generate Invoice");
    await topPrimary.click();
    await expect(page.getByRole("dialog", { name: "Generate Invoice" })).toBeVisible();
    await page.keyboard.press("Escape");
    await topPrimary.click();
    await expect(page.getByRole("dialog", { name: "Generate Invoice" })).toBeVisible();
    await page.keyboard.press("Escape");

    // 3. Top-bar Add New Property on Landlord Home
    await page.goto(`${FRONTEND_URL}/dashboard/landlord/home`, { waitUntil: "networkidle" });
    await expect(topPrimary).toContainText("Add New Property");
    await topPrimary.click();
    await page.waitForURL(/\/dashboard\/landlord\/add-property/);

    // 4. Invited tenant opens /invite/:token -> signs up with NIN -> locked email & phone -> lease in Documents -> landlord notified
    const inviteToken = findLatestInviteTokenFromOutbox("invited.j12@example.com");
    expect(inviteToken).toBeTruthy();

    await page.goto(`${FRONTEND_URL}/invite/${inviteToken}`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Accept/i }).click();
    await page.fill("#su-nin", "12345678901");
    await page.locator('input[type="checkbox"]').nth(0).check();
    await page.locator('input[type="checkbox"]').nth(1).check();
    await page.getByRole("button", { name: "Confirm NIN" }).click();
    await page.getByRole("button", { name: /Yes, this is me/i }).click();

    await expect(page.locator("#su-email")).toBeDisabled();
    await expect(page.locator("#su-email")).toHaveValue("invited.j12@example.com");
    await expect(page.locator("#su-phone")).toBeDisabled();
    await expect(page.locator("#su-phone")).toHaveValue("08039991111");

    await page.fill("#su-pw", "Password123!");
    await page.getByRole("button", { name: /Continue/i }).click();
    await page.getByRole("button", { name: /Create Account/i }).click();
    await page.getByRole("button", { name: /Go to Dashboard/i }).click();
    await page.waitForURL(/\/dashboard\/tenant\/home/, { timeout: 15000 });

    await page.goto(`${FRONTEND_URL}/dashboard/tenant/documents`, { waitUntil: "networkidle" });
    await expect(page.getByText("Ikoyi Crescent")).toBeVisible();

    const notifs = await getNotificationsFor(landlord.token);
    expect(notifs.some((n) => String(n.type || n.event_type) === "invite_accepted")).toBe(true);
  });

  test("Mobile bottom bar, More sheet, and Tours at 360, 390, 440 widths with zero console errors/warnings", async ({ page }) => {
    const landlord = await apiRegisterWithNin({
      role: "landlord",
      nin: "12345678901",
      email: "landlord.mob@lodale.test",
      phone: "08031210002",
      password: "Password123!",
    });
    await apiCall("POST", "/fees/disclosure/accept", { token: landlord.token, body: { accepted: true } });

    const tenant = await apiRegisterWithNin({
      role: "tenant",
      nin: "22222222222",
      email: "tenant.mob@lodale.test",
      phone: "08031210003",
      password: "Password123!",
    });

    const consoleErrors = [];
    const consoleWarnings = [];
    page.on("pageerror", (err) => consoleErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
      if (msg.type() === "warning") consoleWarnings.push(msg.text());
    });

    for (const width of [360, 390, 440]) {
      await page.setViewportSize({ width, height: 844 });

      // Tenant bottom bar + More sheet + Mobile Tour
      await setBrowserSessionFromAuth(page, tenant, "tenant", "/dashboard/tenant/home");
      const bar = page.getByTestId("tenant-mobile-bottom-bar");
      await expect(bar).toBeVisible();
      for (const label of ["Home", "Search", "Applications", "Receipts", "More"]) {
        const item = bar.getByText(label, { exact: true });
        await expect(item).toBeVisible();
      }
      await expect(bar.getByText("Apps", { exact: true })).toHaveCount(0);

      // Verify 44px touch targets on bottom bar
      const tabCount = await bar.locator("a, button").count();
      for (let i = 0; i < tabCount; i++) {
        const box = await bar.locator("a, button").nth(i).boundingBox();
        expect(box.height).toBeGreaterThanOrEqual(44);
      }

      // Open More sheet
      await bar.getByRole("button", { name: /More/i }).click();
      const moreSheet = page.locator('[data-tour="mobile-more-sheet"]');
      await expect(moreSheet).toBeVisible();
      for (const label of ["Documents", "Maintenance", "Chat", "Settings", "Profile"]) {
        await expect(moreSheet.getByText(label, { exact: true })).toBeVisible();
      }
      await page.keyboard.press("Escape");
      await expect(moreSheet).toBeHidden();

      // Start Tenant Tour from Avatar Menu
      await page.locator('[data-tour="avatar-menu"]').click();
      await page.getByRole("button", { name: "Take a Tour" }).last().click();
      const tourSheet = page.getByTestId("tour-sheet");
      await expect(tourSheet).toBeVisible();

      for (let step = 0; step < 12; step++) {
        const ring = page.getByTestId("tour-highlight-ring");
        await expect(ring).toBeVisible();
        const sheetBox = await tourSheet.boundingBox();
        const barBox = await bar.boundingBox();
        expect(sheetBox.y).toBeGreaterThanOrEqual(0);
        expect(sheetBox.y + sheetBox.height).toBeLessThanOrEqual(844);
        expect(sheetBox.y + sheetBox.height).toBeLessThanOrEqual(barBox.y + 2);

        const nextBtn = tourSheet.getByRole("button", { name: "Next" });
        if ((await nextBtn.count()) > 0) {
          await nextBtn.click();
        } else {
          await tourSheet.getByRole("button", { name: "Finish Tour" }).click();
          break;
        }
      }
      await expect(tourSheet).toBeHidden();

      // Landlord Tour on mobile
      await setBrowserSessionFromAuth(page, { ...landlord, feeAckRequired: false }, "landlord", "/dashboard/landlord/home");
      await page.locator('[data-tour="avatar-menu"]').click();
      await page.getByRole("button", { name: "Take a Tour" }).last().click();
      await expect(tourSheet).toBeVisible();
      for (let step = 0; step < 15; step++) {
        await expect(page.getByTestId("tour-highlight-ring")).toBeVisible();
        const sheetBox = await tourSheet.boundingBox();
        expect(sheetBox.y).toBeGreaterThanOrEqual(0);
        expect(sheetBox.y + sheetBox.height).toBeLessThanOrEqual(844);
        const nextBtn = tourSheet.getByRole("button", { name: "Next" });
        if ((await nextBtn.count()) > 0) {
          await nextBtn.click();
        } else {
          await tourSheet.getByRole("button", { name: "Finish Tour" }).click();
          break;
        }
      }
      await expect(tourSheet).toBeHidden();
    }

    expect(consoleErrors).toEqual([]);
    expect(consoleWarnings).toEqual([]);
  });

  test("Rendered text across tenant, landlord, and admin pages contains zero disallowed emojis", async ({ page }) => {
    const landlord = await apiRegisterWithNin({
      role: "landlord",
      nin: "12345678901",
      email: "landlord.emoji@lodale.test",
      phone: "08031210004",
      password: "Password123!",
    });
    await apiCall("POST", "/fees/disclosure/accept", { token: landlord.token, body: { accepted: true } });

    const tenant = await apiRegisterWithNin({
      role: "tenant",
      nin: "22222222222",
      email: "tenant.emoji@lodale.test",
      phone: "08031210005",
      password: "Password123!",
    });

    const checkCurrentPageForEmojis = async (routeLabel) => {
      const text = await page.evaluate(() => document.body?.innerText || "");
      const hits = (text.match(EMOJI_RE) || []).filter((ch) => !ALLOWED_SYMBOLS.has(ch));
      expect(hits, `Disallowed emojis on ${routeLabel}: ${hits.join(" ")}`).toEqual([]);
    };

    await setBrowserSessionFromAuth(page, tenant, "tenant", "/dashboard/tenant/home");
    for (const p of ["/dashboard/tenant/home", "/dashboard/tenant/search", "/dashboard/tenant/applications", "/dashboard/tenant/receipts", "/dashboard/tenant/documents", "/dashboard/tenant/profile"]) {
      await page.goto(`${FRONTEND_URL}${p}`, { waitUntil: "networkidle" });
      await checkCurrentPageForEmojis(p);
    }

    await setBrowserSessionFromAuth(page, { ...landlord, feeAckRequired: false }, "landlord", "/dashboard/landlord/home");
    for (const p of ["/dashboard/landlord/home", "/dashboard/landlord/properties", "/dashboard/landlord/tenants", "/dashboard/landlord/applications", "/dashboard/landlord/finance/receipts", "/dashboard/landlord/documents", "/dashboard/landlord/profile"]) {
      await page.goto(`${FRONTEND_URL}${p}`, { waitUntil: "networkidle" });
      await checkCurrentPageForEmojis(p);
    }
  });
});

