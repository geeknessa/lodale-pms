import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "@playwright/test";
import { ROUTES_BY_ROLE } from "./routes.js";
import { createAuthenticatedContext, loginRoleAndSaveState } from "./helpers/login.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IS_QUICK = process.env.QA_QUICK === "1";
const VIEWPORTS = process.env.QA_VIEWPORTS
  ? process.env.QA_VIEWPORTS.split(",").map((v) => Number(v.trim())).filter(Boolean)
  : IS_QUICK
    ? [390, 1440]
    : [360, 390, 440, 768, 1024, 1366, 1440];
const THEMES = process.env.QA_THEMES
  ? process.env.QA_THEMES.split(",").map((t) => t.trim()).filter(Boolean)
  : IS_QUICK
    ? ["light"]
    : ["light", "dark"];

const REPO_ROOT = path.resolve(__dirname, "../..");
const SCREENSHOT_DIR = path.join(REPO_ROOT, "docs", "screenshots", "qa");
const QA_DOCS_DIR = path.join(REPO_ROOT, "docs", "qa");

function sanitizeRoute(route) {
  return route.replace(/^\//, "").replace(/\//g, "_") || "root";
}

test("Lodale full role/route/viewport/theme QA audit", async ({ browser }) => {
  test.setTimeout(15 * 60 * 1000);
  fs.mkdirSync(QA_DOCS_DIR, { recursive: true });

  // Authenticate all roles through the real UI first
  for (const role of ["landlord", "manager", "tenant", "admin"]) {
    await loginRoleAndSaveState(browser, role);
  }

  const results = [];

  for (const [role, routes] of Object.entries(ROUTES_BY_ROLE)) {
    const context = await createAuthenticatedContext(browser, role);
    const roleShotDir = path.join(SCREENSHOT_DIR, role);
    fs.mkdirSync(roleShotDir, { recursive: true });

    const page = await context.newPage();

    for (const route of routes) {
      for (const width of VIEWPORTS) {
        for (const theme of THEMES) {
          const consoleErrors = [];
          const consoleWarnings = [];
          const pageErrors = [];
          const failedRequests = [];

          const onConsole = (msg) => {
            if (msg.type() === "error") consoleErrors.push(msg.text());
            else if (msg.type() === "warning") consoleWarnings.push(msg.text());
          };
          const onPageError = (err) => pageErrors.push(err.message);
          const onRequestFailed = (req) =>
            failedRequests.push(`${req.method()} ${req.url()} (${req.failure()?.errorText || "failed"})`);
          const onResponse = (res) => {
            if (res.status() >= 400 && !res.url().includes("favicon")) {
              failedRequests.push(`${res.status()} ${res.url()}`);
            }
          };

          page.on("console", onConsole);
          page.on("pageerror", onPageError);
          page.on("requestfailed", onRequestFailed);
          page.on("response", onResponse);

          await page.setViewportSize({ width, height: 900 });
          await page.addInitScript((t) => {
            window.localStorage.setItem("theme", t);
          }, theme);

          await page.goto(route, { waitUntil: "domcontentloaded", timeout: 30000 });
          await page.evaluate((t) => {
            window.localStorage.setItem("theme", t);
            document.body.classList.toggle("dark", t === "dark");
            document.documentElement.classList.toggle("dark", t === "dark");
          }, theme);

          await page.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => { });
          await page.waitForTimeout(200);

          const auditMetrics = await page.evaluate(() => {
            const docW = document.documentElement.scrollWidth;
            const winW = window.innerWidth;
            const hasOverflow = docW > winW;
            const offenders = [];

            if (hasOverflow) {
              const all = document.querySelectorAll("*");
              for (const el of all) {
                const rect = el.getBoundingClientRect();
                if (rect.width > 0 && rect.right > winW + 1) {
                  const tag = el.tagName.toLowerCase();
                  const id = el.id ? `#${el.id}` : "";
                  const cls = typeof el.className === "string"
                    ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".")
                    : "";
                  offenders.push({
                    selector: `${tag}${id}${cls}`,
                    right: Math.round(rect.right),
                    overflowPx: Math.round(rect.right - winW),
                  });
                }
              }
              offenders.sort((a, b) => b.overflowPx - a.overflowPx);
            }

            const brokenImages = Array.from(document.images)
              .filter((img) => !img.complete || img.naturalWidth === 0)
              .map((img) => img.getAttribute("src") || "(no src)");

            return {
              scrollWidth: docW,
              innerWidth: winW,
              hasOverflow,
              offendingSelectors: offenders.slice(0, 5).map((o) => `${o.selector} (+${o.overflowPx}px)`),
              brokenImages,
            };
          });

          const shotFile = `${sanitizeRoute(route)}-${width}-${theme}.png`;
          await page.screenshot({ path: path.join(roleShotDir, shotFile), fullPage: false });

          page.off("console", onConsole);
          page.off("pageerror", onPageError);
          page.off("requestfailed", onRequestFailed);
          page.off("response", onResponse);

          results.push({
            role,
            route,
            width,
            theme,
            consoleErrors,
            consoleWarnings,
            pageErrors,
            failedRequests,
            hasOverflow: auditMetrics.hasOverflow,
            scrollWidth: auditMetrics.scrollWidth,
            innerWidth: auditMetrics.innerWidth,
            offendingSelectors: auditMetrics.offendingSelectors,
            brokenImages: auditMetrics.brokenImages,
            screenshot: `docs/screenshots/qa/${role}/${shotFile}`,
          });
        }
      }
    }

    await context.close();
  }

  fs.writeFileSync(
    path.join(QA_DOCS_DIR, "audit-results.json"),
    JSON.stringify({ generatedAt: new Date().toISOString(), quick: IS_QUICK, results }, null, 2),
    "utf-8"
  );

  // Build Markdown report
  const lines = [
    "# Lodale QA Browser Audit Report",
    "",
    `- **Generated:** ${new Date().toISOString()}`,
    `- **Mode:** ${IS_QUICK ? "Quick (390px, 1440px · light)" : "Full (360..1440px · light & dark)"}`,
    `- **Total checks:** ${results.length}`,
    "",
  ];

  for (const role of Object.keys(ROUTES_BY_ROLE)) {
    const roleRows = results.filter((r) => r.role === role);
    lines.push(`## Role: \`${role}\``, "");
    lines.push("| Route | Width | Theme | Console Errors | Page Errors | Failed Net | Overflow | Broken Imgs |");
    lines.push("|---|---:|---|---:|---:|---:|---|---:|");
    for (const r of roleRows) {
      const overflowText = r.hasOverflow
        ? `YES (${r.offendingSelectors.join(", ") || `${r.scrollWidth}>${r.innerWidth}`})`
        : "No";
      lines.push(
        `| \`${r.route}\` | ${r.width} | ${r.theme} | ${r.consoleErrors.length} | ${r.pageErrors.length} | ${r.failedRequests.length} | ${overflowText} | ${r.brokenImages.length} |`
      );
    }
    lines.push("");
  }

  fs.writeFileSync(path.join(QA_DOCS_DIR, "audit-report.md"), lines.join("\n"), "utf-8");
});

