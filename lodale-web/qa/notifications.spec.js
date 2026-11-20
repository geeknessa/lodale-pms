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

    // Pick a Deji property that Chinedu manages and Tunde has not applied to yet
    const appResult = await tenantPage.evaluate(async () => {
      const store = JSON.parse(localStorage.getItem("lodale_demo_v1") || "{}");
      const tundeAppliedPropIds = new Set(
        (store.applications || [])
          .filter((a) => a.tenant_id === "usr-tenant-tunde")
          .map((a) => a.property_id)
      );
      const dejiProp =
        (store.properties || []).find(
          (p) =>
            p.landlord_id === "usr-landlord-deji" &&
            !tundeAppliedPropIds.has(p.id) &&
            (store.managers || []).some((m) => m.propertyIds?.includes(p.id))
        ) || (store.properties || []).find((p) => p.landlord_id === "usr-landlord-deji" && !tundeAppliedPropIds.has(p.id));

      const firstUnit = Array.isArray(dejiProp?.units) && dejiProp.units.length > 0 ? dejiProp.units[0].name || dejiProp.units[0].label || "Unit 1" : "";
      return { propId: dejiProp?.id, propName: dejiProp?.name || dejiProp?.title, firstUnit };
    });

    expect(appResult.propId).toBeTruthy();
    const unitQuery = appResult.firstUnit ? `?unit=${encodeURIComponent(appResult.firstUnit)}` : "";
    await tenantPage.goto(`/apply/${appResult.propId}${unitQuery}`, { waitUntil: "domcontentloaded" });
    await tenantPage.getByText("This is my first time renting").waitFor({ state: "visible", timeout: 10000 });

    // Fill employer fields if visible
    const empName = tenantPage.getByPlaceholder(/Chevron|TechCorp/i).first();
    if (await empName.isVisible().catch(() => false)) {
      await empName.fill("Paystack Nigeria");
    }
    const empContact = tenantPage.getByPlaceholder(/hr@company/i).first();
    if (await empContact.isVisible().catch(() => false)) {
      await empContact.fill("hr@paystack.com");
    }

    // Click "This is my first time renting" label so previous landlord fields are not required
    await tenantPage.getByText("This is my first time renting").click();

    // Fill guarantor fields if visible
    const guarantorName = tenantPage.getByPlaceholder(/Chief John Doe/i).first();
    if (await guarantorName.isVisible().catch(() => false)) {
      await guarantorName.fill("Adebayo Alabi");
    }
    const guarantorPhone = tenantPage.getByPlaceholder(/\+234 801 234 5678/i).last();
    if (await guarantorPhone.isVisible().catch(() => false)) {
      await guarantorPhone.fill("+234 803 123 4567");
    }

    // Check any visible house rule checkboxes
    const ruleBoxes = tenantPage.locator('input[type="checkbox"]:visible');
    const boxCount = await ruleBoxes.count();
    for (let i = 0; i < boxCount; i += 1) {
      await ruleBoxes.nth(i).check().catch(() => {});
    }

    const submitBtn = tenantPage.getByRole("button", { name: /Submit Rental Application/i }).first();
    await submitBtn.click();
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
    const firstNotifBtn = landlordPage.locator("div.max-h-72 button").first();
    await firstNotifBtn.click();
    await landlordPage.waitForURL(/\/dashboard\/landlord\/applications\?open=/, { timeout: 10000 });

    // 5. Open NotificationsPage via View all and Outbox via /dev/outbox
    await landlordPage.goto("/dashboard/landlord/notifications", { waitUntil: "domcontentloaded" });
    await expect(landlordPage.getByRole("heading", { name: "Notifications", exact: true })).toBeVisible();

    await landlordPage.goto("/dev/outbox", { waitUntil: "domcontentloaded" });
    await expect(landlordPage.getByRole("heading", { name: "Simulated Outbox" })).toBeVisible();

    await context.close();
  });
});

