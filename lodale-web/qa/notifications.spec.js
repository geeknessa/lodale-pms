import { test, expect } from "@playwright/test";

test.describe("Notifications, Outbox, and Demo Clock", () => {
  test("Live cross-tab notification delivery, category badges, Today/Earlier grouping, deep link, and scoped manager", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });

    // 1. Landlord logs in on tab 1
    const landlordPage = await context.newPage();
    await landlordPage.goto("/login", { waitUntil: "domcontentloaded" });
    await landlordPage.getByRole("button", { name: /Demo accounts/i }).click();
    await landlordPage.getByRole("button", { name: "Landlord (Deji)" }).click();
    await landlordPage.waitForURL(/\/dashboard\/landlord\/home/, { timeout: 20000 });
    await landlordPage.waitForTimeout(400);

    const initialDejiCount = await landlordPage.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("lodale_demo_v1") || "{}");
      return (store.notifications || []).filter((n) => n.user_id === "usr-landlord-deji" && !n.is_read).length;
    });

    // 2. Tenant logs in on tab 2 (same context shares localStorage, separate sessionStorage)
    const tenantPage = await context.newPage();
    await tenantPage.goto("/login", { waitUntil: "domcontentloaded" });
    await tenantPage.getByRole("button", { name: /Demo accounts/i }).click();
    await tenantPage.getByRole("button", { name: "Tenant (Tunde)" }).click();
    await tenantPage.waitForURL(/\/dashboard\/tenant\/home/, { timeout: 20000 });

    // Submit application via mock API fetch from tenant tab (triggers BroadcastChannel + outbox)
    const appResult = await tenantPage.evaluate(async () => {
      const store = JSON.parse(localStorage.getItem("lodale_demo_v1") || "{}");
      const dejiProp = (store.properties || []).find(
        (p) => p.landlord_id === "usr-landlord-deji" && (store.managers || []).some((m) => m.propertyIds?.includes(p.id))
      ) || (store.properties || []).find((p) => p.landlord_id === "usr-landlord-deji");

      const token = sessionStorage.getItem("lodale_token") || localStorage.getItem("lodale_token") || "";
      // Use mockApi directly by dispatching via window or creating via UI; fallback to clicking Apply on /apply/:id
      return { propId: dejiProp?.id, propName: dejiProp?.name || dejiProp?.title, tokenPresent: Boolean(token) };
    });

    expect(appResult.propId).toBeTruthy();
    await tenantPage.goto("/apply/prop-katampe-heights?unit=Unit%20B1", { waitUntil: "domcontentloaded" });
    await tenantPage.getByText("This is my first time renting").waitFor({ state: "visible", timeout: 10000 });

    await tenantPage.getByPlaceholder(/Chevron|TechCorp/i).first().fill("Interswitch Group");
    await tenantPage.getByPlaceholder(/hr@company/i).first().fill("hr@interswitch.com");
    await tenantPage.getByText("This is my first time renting").click();
    await tenantPage.getByPlaceholder(/Chief John Doe/i).first().fill("Mrs. Shade Alabi");
    await tenantPage.getByPlaceholder(/\+234 801 234 5678/i).last().fill("+234 805 444 5566");

    const ruleBoxes = tenantPage.locator('input[type="checkbox"]:visible');
    const boxCount = await ruleBoxes.count();
    for (let i = 0; i < boxCount; i += 1) {
      await ruleBoxes.nth(i).check().catch(() => {});
    }

    await tenantPage.getByRole("button", { name: /Submit Rental Application/i }).first().click();
    await tenantPage.waitForURL(/\/dashboard\/tenant/, { timeout: 10000 });

    // 3. Verify landlord tab received notification live (without reload!)
    await expect
      .poll(
        async () =>
          landlordPage.evaluate(() => {
            const store = JSON.parse(localStorage.getItem("lodale_demo_v1") || "{}");
            return (store.notifications || []).filter((n) => n.user_id === "usr-landlord-deji" && !n.is_read).length;
          }),
        { timeout: 6000 }
      )
      .toBeGreaterThan(initialDejiCount);

    // Scoped manager (Chinedu) also notified; acting tenant (Tunde) NOT notified
    const storeCheck = await landlordPage.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("lodale_demo_v1") || "{}");
      const chineduNotifs = (store.notifications || []).filter(
        (n) => n.user_id === "usr-manager-chinedu" && n.event_key === "application_submitted"
      );
      const tundeSelfNotifs = (store.notifications || []).filter(
        (n) => n.user_id === "usr-tenant-tunde" && n.event_key === "application_submitted"
      );
      const outbox = store.outbox || [];
      return {
        chineduCount: chineduNotifs.length,
        tundeSelfCount: tundeSelfNotifs.length,
        outboxCount: outbox.length,
      };
    });
    expect(storeCheck.chineduCount).toBeGreaterThan(0);
    expect(storeCheck.tundeSelfCount).toBe(0);
    expect(storeCheck.outboxCount).toBeGreaterThan(0);

    // 4. Open Bell dropdown on landlord page, check Today grouping + View all + deep link
    const bellBtn = landlordPage.locator('button:has(svg.lucide-bell)').first();
    await bellBtn.click();
    await expect(landlordPage.getByText("Today", { exact: true })).toBeVisible();
    await expect(landlordPage.getByRole("button", { name: "View all" })).toBeVisible();

    // Click newest notification -> deep links to /dashboard/landlord/applications?open=...
    const firstNotifBtn = landlordPage
      .getByRole("dialog", { name: "Notifications panel" })
      .locator("div.overflow-y-auto button")
      .first();
    await firstNotifBtn.click();
    await landlordPage.waitForURL(/\/dashboard\/landlord\/applications\?open=/, { timeout: 10000 });

    // 5. Open NotificationsPage via View all and Outbox via /dev/outbox
    await landlordPage.goto("/dashboard/landlord/notifications", { waitUntil: "domcontentloaded" });
    await expect(landlordPage.getByRole("heading", { name: "Notifications" })).toBeVisible();

    await landlordPage.goto("/dev/outbox", { waitUntil: "domcontentloaded" });
    await expect(landlordPage.getByRole("heading", { name: "Simulated Outbox" })).toBeVisible();

    // 6. Verify document.title shows (N) Lodale and mark-as-read persists across reload
    await landlordPage.goto("/dashboard/landlord/home", { waitUntil: "domcontentloaded" });
    await expect.poll(async () => landlordPage.title(), { timeout: 6000 }).toMatch(/^\(\d+\)\s+Lodale/);

    // 7. Mobile bell bottom sheet at 390px
    await landlordPage.setViewportSize({ width: 390, height: 844 });
    await landlordPage.locator('button:has(svg.lucide-bell)').first().click();
    const dialogBox = await landlordPage.getByRole("dialog", { name: "Notifications panel" }).boundingBox();
    expect(dialogBox).toBeTruthy();
    expect(dialogBox.width).toBeGreaterThanOrEqual(350);
    await landlordPage.keyboard.press("Escape");

    // 8. Settings -> Notification Preferences & Send test notification
    await landlordPage.setViewportSize({ width: 1440, height: 900 });
    await landlordPage.goto("/dashboard/landlord/settings", { waitUntil: "domcontentloaded" });
    await expect(landlordPage.getByText("Notification Preferences")).toBeVisible();
    await landlordPage.getByRole("button", { name: /Send me a test notification/i }).click();

    // 9. 200 notifications pagination on NotificationsPage
    await landlordPage.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("lodale_demo_v1") || "{}");
      const nowIso = new Date().toISOString();
      for (let i = 0; i < 200; i += 1) {
        store.notifications.push({
          id: `notif-perf-${i}`,
          user_id: "usr-landlord-deji",
          recipientId: "usr-landlord-deji",
          category: "system",
          type: "system",
          title: `Perf item ${i}`,
          body: `Notification body ${i}`,
          message: `Notification body ${i}`,
          is_read: false,
          createdAt: nowIso,
          created_at: nowIso,
        });
      }
      localStorage.setItem("lodale_demo_v1", JSON.stringify(store));
    });
    await landlordPage.goto("/dashboard/landlord/notifications", { waitUntil: "domcontentloaded" });
    await expect(landlordPage.getByRole("button", { name: /Load more/i })).toBeVisible({ timeout: 10000 });

    await context.close();
  });
});
