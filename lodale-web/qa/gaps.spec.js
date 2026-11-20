import { test, expect } from "@playwright/test";
import { ROUTES_BY_ROLE } from "./routes.js";
import { createAuthenticatedContext, loginRoleAndSaveState } from "./helpers/login.js";
import fs from "node:fs";
import path from "node:path";

test.describe.configure({ mode: "parallel" });

async function getContextForRole(browser, role, viewport, colorScheme = "light") {
  if (role === "public") {
    return browser.newContext({ viewport, colorScheme });
  }
  const authFile = path.resolve(process.cwd(), "qa", ".auth", `${role}.json`);
  if (!fs.existsSync(authFile)) {
    await loginRoleAndSaveState(browser, role);
  }
  const ctx = await createAuthenticatedContext(browser, role, viewport);
  return ctx;
}

// (a) Filter bars: 1366 & 1440 single-row, <= 4 controls
for (const width of [1366, 1440]) {
  for (const role of ["landlord", "manager", "tenant", "admin"]) {
    test(`(a) FilterBars single-row at ${width}px [${role}]`, async ({ browser }) => {
      test.setTimeout(90_000);
      const ctx = await getContextForRole(browser, role, { width, height: 900 });
      const page = await ctx.newPage();
      const failures = [];

      for (const route of ROUTES_BY_ROLE[role]) {
        await page.goto(route, { waitUntil: "domcontentloaded", timeout: 25_000 });
        await page.waitForSelector("main, h1", { timeout: 10_000 }).catch(() => {});
        await page.waitForTimeout(250);

        const fbResult = await page.evaluate(() => {
          const fb = document.querySelector('[data-tour="filter-bar"]');
          if (!fb) return null;
          const controls = Array.from(fb.querySelectorAll("input:not([type='hidden']), select"))
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.height > 0;
            });
          const tops = controls.map((el) => Math.round(el.getBoundingClientRect().top));
          const minTop = tops.length ? Math.min(...tops) : 0;
          const maxTop = tops.length ? Math.max(...tops) : 0;
          return {
            count: controls.length,
            topSpread: maxTop - minTop,
          };
        });

        if (fbResult && (fbResult.count > 4 || fbResult.topSpread > 18)) {
          failures.push(`${route}: count=${fbResult.count}, topSpread=${fbResult.topSpread}px`);
        }
      }

      await ctx.close();
      expect(failures, `FilterBar issues at ${width}px for ${role}: ${failures.join("; ")}`).toEqual([]);
    });
  }
}

// (b) Tours at 1440 and 390
for (const role of ["landlord", "manager", "tenant"]) {
  for (const width of [1440, 390]) {
    test(`(b) Spotlight Tour [${role}] at ${width}px`, async ({ browser }) => {
      test.setTimeout(60_000);
      const height = width >= 768 ? 900 : 844;
      const ctx = await getContextForRole(browser, role, { width, height });
      const page = await ctx.newPage();
      const home = ROUTES_BY_ROLE[role][0];
      await page.goto(home, { waitUntil: "domcontentloaded", timeout: 25_000 });
      await page.waitForSelector("main, h1", { timeout: 10_000 });

      if (width >= 768) {
        await page.getByRole("button", { name: /Take a Tour/i }).click();
      } else {
        await page.getByRole("button", { name: /Account menu/i }).click();
        await page.getByRole("button", { name: /Restart tours/i }).click();
      }

      const dialog = page.getByRole("dialog", { name: /Workspace Tour/i });
      await expect(dialog).toBeVisible();

      for (let step = 0; step < 12; step++) {
        const box = await dialog.boundingBox();
        expect(box).not.toBeNull();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width + 2);
        expect(box.y + box.height).toBeLessThanOrEqual(height + 2);

        const nextBtn = dialog.getByRole("button", { name: "Next" });
        if (await nextBtn.isVisible().catch(() => false)) {
          await nextBtn.click();
          await page.waitForTimeout(150);
        } else {
          await dialog.getByRole("button", { name: /Finish Tour/i }).click();
          break;
        }
      }
      await expect(dialog).toBeHidden();
      await ctx.close();
    });
  }
}

// (c) Typing across role routes + forms/modals/drawers
for (const role of ["landlord", "manager", "tenant", "admin"]) {
  test(`(c) Typing stability crawl [${role}]`, async ({ browser }) => {
    test.setTimeout(150_000);
    const ctx = await getContextForRole(browser, role, { width: 1440, height: 900 });
    const page = await ctx.newPage();
    const failures = [];

    for (const route of ROUTES_BY_ROLE[role]) {
      await page.goto(route, { waitUntil: "domcontentloaded", timeout: 25_000 });
      await page.waitForSelector("main, h1", { timeout: 10_000 }).catch(() => {});
      await page.waitForTimeout(200);

      // Test first visible text input on page (e.g. FilterBar search or form input)
      const inp = page.locator("main input[type='text']:visible, main input[type='search']:visible, main textarea:visible").first();
      if (await inp.isVisible().catch(() => false)) {
        const isRO = await inp.evaluate((el) => el.readOnly || el.disabled).catch(() => true);
        if (!isRO) {
          await inp.click();
          await inp.fill("");
          await inp.pressSequentially("Chinedu Okeke", { delay: 40 });
          const focused = await inp.evaluate((el) => document.activeElement === el);
          const val = await inp.inputValue();
          if (!focused || val !== "Chinedu Okeke") {
            failures.push(`${route} inline input: focused=${focused}, val="${val}"`);
          }
        }
      }

      // Open primary modal/drawer trigger if present and test first text input inside dialog
      const trigger = page.locator("main button:visible").filter({ hasText: /Add Manager|Generate Invoice|Invite Tenant|Edit|Request|New/i }).first();
      if (await trigger.isVisible().catch(() => false)) {
        await trigger.click({ timeout: 2000 }).catch(() => {});
        await page.waitForTimeout(200);
        const dialogInp = page.locator("[role='dialog'] input:not([type='date']):not([type='number']):not([type='checkbox']):not([type='file']):visible, [role='dialog'] textarea:visible").first();
        if (await dialogInp.isVisible().catch(() => false)) {
          const isRO = await dialogInp.evaluate((el) => el.readOnly || el.disabled).catch(() => true);
          if (!isRO) {
            await dialogInp.click();
            await dialogInp.fill("");
            await dialogInp.selectText().catch(() => {});
            await page.keyboard.press("Backspace");
            await dialogInp.pressSequentially("Chinedu Okeke", { delay: 40 });
            const focused = await dialogInp.evaluate((el) => document.activeElement === el);
            const val = await dialogInp.inputValue();
            if (!focused || val !== "Chinedu Okeke") {
              failures.push(`${route} dialog input: focused=${focused}, val="${val}"`);
            }
          }
        }
        await page.keyboard.press("Escape").catch(() => {});
      }
    }

    await ctx.close();
    expect(failures, `Typing failures for ${role}: ${failures.join("; ")}`).toEqual([]);
  });
}

// (d), (e), (f) Dark mode, 768/1366 overflow, placeholders, and contrast
for (const role of ["landlord", "manager", "tenant", "admin"]) {
  test(`(d)(e)(f) Dark mode, 768/1366 overflow, placeholders, contrast [${role}]`, async ({ browser }) => {
    test.setTimeout(150_000);
    const ctx = await getContextForRole(browser, role, { width: 1366, height: 900 }, "dark");
    const page = await ctx.newPage();

    const overflowIssues = [];
    const placeholderHits = [];
    const contrastIssues = [];

    for (const width of [768, 1366]) {
      await page.setViewportSize({ width, height: 900 });
      for (const route of ROUTES_BY_ROLE[role]) {
        await page.goto(route, { waitUntil: "domcontentloaded", timeout: 25_000 });
        await page.waitForSelector("main, h1", { timeout: 10_000 }).catch(() => {});
        // Force dark class on html + body for dark mode check
        await page.evaluate(() => {
          localStorage.setItem("theme", "dark");
          document.documentElement.classList.add("dark");
          document.body.classList.add("dark");
        });
        await page.waitForTimeout(200);

        const check = await page.evaluate(() => {
          const overflow = document.documentElement.scrollWidth > window.innerWidth + 2;
          const text = document.querySelector("main")?.innerText || "";
          const badTokens = [];
          if (/\bundefined\b/i.test(text)) badTokens.push("undefined");
          if (/\bNaN\b/.test(text)) badTokens.push("NaN");
          if (/Your Home/i.test(text)) badTokens.push("Your Home");
          if (/\bN\/A\b/.test(text)) badTokens.push("N/A");

          // Dark mode contrast check on visible headings/paragraphs/cells
          function parseRgb(str) {
            const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
            if (!m) return null;
            return { r: +m[1], g: +m[2], b: +m[3], a: m[4] !== undefined ? +m[4] : 1 };
          }
          function lum({ r, g, b }) {
            const a = [r, g, b].map((v) => {
              v /= 255;
              return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
            });
            return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
          }
          function getBg(el) {
            let cur = el;
            while (cur) {
              const bg = parseRgb(getComputedStyle(cur).backgroundColor);
              if (bg && bg.a > 0.2) return bg;
              cur = cur.parentElement;
            }
            return { r: 10, g: 18, b: 14, a: 1 };
          }

          const lowContrast = [];
          for (const el of Array.from(document.querySelectorAll("main h1, main h2, main h3, main p, main td")).slice(0, 60)) {
            if (!el.textContent?.trim()) continue;
            const cs = getComputedStyle(el);
            if (cs.display === "none" || cs.visibility === "hidden") continue;
            const fg = parseRgb(cs.color);
            const bg = getBg(el);
            if (!fg || !bg) continue;
            const l1 = lum(fg);
            const l2 = lum(bg);
            const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
            if (ratio < 3.0) {
              lowContrast.push(`${el.tagName}:${ratio.toFixed(2)}("${el.textContent.trim().slice(0, 20)}")`);
            }
          }
          return { overflow, badTokens, lowContrast: lowContrast.slice(0, 5) };
        });

        if (check.overflow) overflowIssues.push(`${route}@${width}`);
        if (check.badTokens.length) placeholderHits.push(`${route}@${width}: ${check.badTokens.join(",")}`);
        if (check.lowContrast.length) contrastIssues.push(`${route}@${width}: ${check.lowContrast.join(",")}`);
      }
    }

    await ctx.close();
    expect(overflowIssues, `Overflow: ${overflowIssues.join("; ")}`).toEqual([]);
    expect(placeholderHits, `Placeholders: ${placeholderHits.join("; ")}`).toEqual([]);
    expect(contrastIssues, `Low contrast in dark mode: ${contrastIssues.join("; ")}`).toEqual([]);
  });
}

