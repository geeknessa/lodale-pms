import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "@playwright/test";
import { ROUTES_BY_ROLE } from "./routes.js";
import { createAuthenticatedContext, loginRoleAndSaveState } from "./helpers/login.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRAGMENTS_DIR = path.resolve(__dirname, "../test-results", "fb-fragments");
const MODE = process.env.QA_FB_MODE || "both"; // "buttons" | "fonts" | "both"

test.describe.configure({ mode: "parallel" });

for (const [role, routes] of Object.entries(ROUTES_BY_ROLE)) {
  for (const route of routes) {
    test(`[${role}] ${route} (${MODE})`, async ({ browser }) => {
      test.setTimeout(90_000);
      fs.mkdirSync(FRAGMENTS_DIR, { recursive: true });

      let context;
      if (role === "public") {
        context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      } else {
        const authFile = path.resolve(__dirname, ".auth", `${role}.json`);
        if (!fs.existsSync(authFile)) {
          await loginRoleAndSaveState(browser, role);
        }
        context = await createAuthenticatedContext(browser, role);
      }

      const page = await context.newPage();
      await page.goto(route, { waitUntil: "domcontentloaded", timeout: 30_000 });
      await page.waitForSelector("main, form, h1", { timeout: 15_000 }).catch(() => { });
      await page.waitForTimeout(350);

      let fontItems = [];
      if (MODE === "fonts" || MODE === "both") {
        fontItems = await page.evaluate(() => {
          const bad = [];
          const nodes = document.querySelectorAll("h1, h2, h3, h4, p, button, a, td, th, label, input, select, span");
          for (const el of Array.from(nodes).slice(0, 180)) {
            const text = el.textContent?.trim();
            if (!text) continue;
            const cs = window.getComputedStyle(el);
            if (cs.display === "none" || cs.visibility === "hidden") continue;
            const ff = cs.fontFamily || "";
            if (text === "Lodale" && /Playball|Inria Serif/i.test(ff)) continue;
            if (el.className && typeof el.className === "string" && el.className.includes("font-mono")) continue;
            const isH1 = el.tagName === "H1";
            const isGreeting = Boolean(el.closest("[data-greeting='true']"));
            const ok =
              isH1 || isGreeting
                ? /Inter|Inria Serif/i.test(ff)
                : /Inter|ui-sans-serif|system-ui/i.test(ff) && !/Inria Serif/i.test(ff);
            if (!ok) {
              bad.push({
                tag: el.tagName.toLowerCase(),
                fontFamily: ff,
                text: text.slice(0, 50),
              });
            }
          }
          return bad;
        });
      }

      const buttonResults = [];
      if (MODE === "buttons" || MODE === "both") {
        const selector = "main button:visible, main [role='tab']:visible";
        const count = await page.locator(selector).count();
        const limit = Math.min(count, 10);
        for (let i = 0; i < limit; i++) {
          const btn = page.locator(selector).nth(i);
          if (!(await btn.isVisible({ timeout: 1000 }).catch(() => false))) continue;
          const label = ((await btn.innerText({ timeout: 1500 }).catch(() => "")) || (await btn.getAttribute("aria-label", { timeout: 1500 }).catch(() => "")) || "(icon button)")
            .trim()
            .replace(/\s+/g, " ")
            .slice(0, 50);
          if (/sign out|reset demo|delete account|delete property/i.test(label)) continue;

          const isDisabled = await btn.isDisabled({ timeout: 1500 }).catch(() => false);
          if (isDisabled) {
            buttonResults.push({
              role,
              route,
              label,
              selector: `${selector} >> nth=${i}`,
              result: "Intentionally disabled",
            });
            continue;
          }

          const beforeUrl = page.url();
          const beforeHtmlLen = await page.locator("main").innerHTML({ timeout: 2000 }).then((s) => s.length).catch(() => 0);
          const beforeDialogs = await page.locator("[role='dialog']").count();
          let errMsg = "";
          try {
            await btn.click({ timeout: 2500 });
            await page.waitForTimeout(200);
          } catch (e) {
            errMsg = String(e.message || e).split("\n")[0].slice(0, 80);
          }
          const afterUrl = page.url();
          const afterHtmlLen = await page.locator("main").innerHTML({ timeout: 2000 }).then((s) => s.length).catch(() => 0);
          const afterDialogs = await page.locator("[role='dialog']").count();
          const changed = beforeUrl !== afterUrl || beforeHtmlLen !== afterHtmlLen || afterDialogs !== beforeDialogs;

          buttonResults.push({
            role,
            route,
            label,
            selector: `${selector} >> nth=${i}`,
            result: errMsg ? `Error: ${errMsg}` : changed ? "Interactive (UI/Route changed)" : "Triggered (no DOM delta)",
          });

          if (afterDialogs > beforeDialogs) {
            const closeBtn = page.locator("[role='dialog'] [aria-label*='Close' i], [role='dialog'] button:has-text('Cancel')").first();
            if (await closeBtn.isVisible().catch(() => false)) {
              await closeBtn.click({ timeout: 1500 }).catch(() => { });
            } else {
              await page.keyboard.press("Escape").catch(() => { });
            }
            await page.waitForTimeout(150);
            if ((await page.locator("[role='dialog']").count()) > beforeDialogs) {
              await page.goto(route, { waitUntil: "domcontentloaded", timeout: 20_000 });
              await page.waitForSelector("main, form, h1", { timeout: 10_000 }).catch(() => { });
            }
          }
          if (afterUrl !== beforeUrl) {
            await page.goto(route, { waitUntil: "domcontentloaded", timeout: 20_000 });
            await page.waitForSelector("main, form, h1", { timeout: 10_000 }).catch(() => { });
          }
        }
      }

      const slug = route.replace(/[^a-zA-Z0-9]+/g, "_");
      fs.writeFileSync(
        path.join(FRAGMENTS_DIR, `${role}__${slug}.json`),
        JSON.stringify({ role, route, fontItems, buttonResults }, null, 2),
        "utf-8"
      );

      await context.close();
    });
  }
}
