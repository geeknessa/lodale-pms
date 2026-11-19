import fs from "node:fs";
import path from "node:path";
import { test } from "@playwright/test";
import { ROUTES_BY_ROLE } from "./routes.js";
import { createAuthenticatedContext, loginRoleAndSaveState } from "./helpers/login.js";

const QA_DOCS_DIR = path.resolve(process.cwd(), "..", "docs", "qa");

test("Dynamic button click scan and computed font audit", async ({ browser }) => {
  test.setTimeout(10 * 60 * 1000);
  fs.mkdirSync(QA_DOCS_DIR, { recursive: true });

  for (const role of ["landlord", "manager", "tenant", "admin"]) {
    await loginRoleAndSaveState(browser, role);
  }

  const fontDeviations = [];
  const buttonResults = [];

  for (const [role, routes] of Object.entries(ROUTES_BY_ROLE)) {
    const context = await createAuthenticatedContext(browser, role);
    const page = await context.newPage();

    for (const route of routes) {
      await page.goto(route, { waitUntil: "domcontentloaded", timeout: 30000 });
      await page.waitForTimeout(500);

      // 1. Font audit
      const routeFonts = await page.evaluate(() => {
        const bad = [];
        const nodes = document.querySelectorAll("h1, h2, h3, p, button, a, td, th, label, input, select");
        for (const el of Array.from(nodes).slice(0, 120)) {
          const cs = window.getComputedStyle(el);
          const ff = cs.fontFamily || "";
          const isH1 = el.tagName === "H1";
          const ok = isH1
            ? /Inter|Inria Serif/i.test(ff)
            : /Inter|ui-sans-serif|system-ui/i.test(ff);
          if (!ok && el.textContent?.trim()) {
            bad.push({ tag: el.tagName.toLowerCase(), fontFamily: ff, text: el.textContent.trim().slice(0, 40) });
          }
        }
        return bad.slice(0, 10);
      });
      if (routeFonts.length > 0) {
        fontDeviations.push({ role, route, items: routeFonts });
      }

      // 2. Dynamic button/tab click scan (sample interactive tabs & buttons safely, skipping Sign Out / Reset)
      const clickableCount = await page.locator("main button:visible, main [role='tab']:visible").count();
      const limit = Math.min(clickableCount, 6);
      for (let i = 0; i < limit; i++) {
        const btn = page.locator("main button:visible, main [role='tab']:visible").nth(i);
        const label = (await btn.innerText().catch(() => "")).trim().slice(0, 40) || "(icon button)";
        if (/sign out|delete|reset demo/i.test(label)) continue;

        const beforeUrl = page.url();
        const beforeHtmlLen = await page.locator("main").innerHTML().then((s) => s.length).catch(() => 0);
        let errMsg = "";
        try {
          await btn.click({ timeout: 2000 });
          await page.waitForTimeout(200);
        } catch (e) {
          errMsg = String(e.message || e).slice(0, 80);
        }
        const afterUrl = page.url();
        const afterHtmlLen = await page.locator("main").innerHTML().then((s) => s.length).catch(() => 0);
        const changed = beforeUrl !== afterUrl || beforeHtmlLen !== afterHtmlLen;

        buttonResults.push({
          role,
          route,
          label,
          result: errMsg ? `Error: ${errMsg}` : changed ? "UI/Route changed" : "Triggered",
        });

        if (afterUrl !== beforeUrl) {
          await page.goto(route, { waitUntil: "domcontentloaded", timeout: 20000 });
          await page.waitForTimeout(300);
        }
      }
    }

    await context.close();
  }

  // Write docs/qa/fonts-report.md
  const fontLines = [
    "# Lodale Computed Font Audit Report",
    "",
    `- **Generated:** ${new Date().toISOString()}`,
    `- **Policy:** \`Inter\` for all UI text; \`Inria Serif\` for \`h1\` / greeting.`,
    `- **Pages with deviations:** ${fontDeviations.length}`,
    "",
  ];
  for (const d of fontDeviations) {
    fontLines.push(`## ${d.role} \`${d.route}\``);
    for (const item of d.items) {
      fontLines.push(`- \`<${item.tag}>\` "${item.text}" -> \`${item.fontFamily}\``);
    }
    fontLines.push("");
  }
  fs.writeFileSync(path.join(QA_DOCS_DIR, "fonts-report.md"), fontLines.join("\n"), "utf-8");

  // Append dynamic scan summary to docs/qa/buttons-report.md
  const btnPath = path.join(QA_DOCS_DIR, "buttons-report.md");
  const existing = fs.existsSync(btnPath) ? fs.readFileSync(btnPath, "utf-8") : "";
  const dynSection = [
    "",
    "## Dynamic Button & Tab Click Scan",
    "",
    `- **Total interactive elements tested:** ${buttonResults.length}`,
    `- **Errors:** ${buttonResults.filter((b) => b.result.startsWith("Error")).length}`,
    "",
    "| Role | Page | Element | Result |",
    "|---|---|---|---|",
    ...buttonResults.slice(0, 120).map((b) => `| ${b.role} | \`${b.route}\` | ${b.label.replace(/\|/g, "\\|")} | ${b.result} |`),
    "",
  ].join("\n");
  fs.writeFileSync(btnPath, existing + dynSection, "utf-8");
});

