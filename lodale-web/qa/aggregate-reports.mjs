import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRAGMENTS_DIR = path.resolve(__dirname, "../test-results", "fb-fragments");
const QA_DOCS_DIR = path.resolve(__dirname, "../..", "docs", "qa");
const MODE = process.env.QA_FB_MODE || "both";

fs.mkdirSync(QA_DOCS_DIR, { recursive: true });
const files = fs.existsSync(FRAGMENTS_DIR)
  ? fs.readdirSync(FRAGMENTS_DIR).filter((f) => f.endsWith(".json")).sort()
  : [];

const fragments = files.map((f) => JSON.parse(fs.readFileSync(path.join(FRAGMENTS_DIR, f), "utf-8")));

if (MODE === "fonts" || MODE === "both") {
  const countsByRole = {};
  const pagesWithDeviations = [];
  for (const frag of fragments) {
    countsByRole[frag.role] = (countsByRole[frag.role] || 0) + frag.fontItems.length;
    if (frag.fontItems.length > 0) {
      pagesWithDeviations.push(frag);
    }
  }
  const totalDeviations = Object.values(countsByRole).reduce((a, b) => a + b, 0);
  const lines = [
    "# Lodale Computed Font Audit Report",
    "",
    `- **Generated:** ${new Date().toISOString()}`,
    `- **Policy:** \`Inter\` for all UI text; \`Inria Serif\` only for \`h1\` and greetings.`,
    `- **Total font deviations:** ${totalDeviations}`,
    "",
    "## Deviations per Role",
    "",
    "| Role | Deviations |",
    "|---|---:|",
    ...Object.entries(countsByRole).map(([r, c]) => `| ${r} | ${c} |`),
    "",
  ];
  for (const d of pagesWithDeviations) {
    lines.push(`### ${d.role} \`${d.route}\``);
    for (const item of d.fontItems) {
      lines.push(`- \`<${item.tag}>\` "${item.text}" -> \`${item.fontFamily}\``);
    }
    lines.push("");
  }
  fs.writeFileSync(path.join(QA_DOCS_DIR, "fonts-report.md"), lines.join("\n"), "utf-8");
  console.log(`Wrote docs/qa/fonts-report.md (${totalDeviations} deviations across ${fragments.length} routes).`);
}

if (MODE === "buttons" || MODE === "both") {
  const allButtons = fragments.flatMap((f) => f.buttonResults);
  const errors = allButtons.filter((b) => b.result.startsWith("Error"));
  const noDelta = allButtons.filter((b) => b.result.startsWith("Triggered"));
  const lines = [
    "# Lodale Buttons & Interactive Controls Report",
    "",
    `- **Generated:** ${new Date().toISOString()}`,
    `- **Total elements checked:** ${allButtons.length}`,
    `- **Errors:** ${errors.length}`,
    `- **No DOM delta (review):** ${noDelta.length}`,
    "",
    "| Role | Page | Element Text | Selector | Result |",
    "|---|---|---|---|---|",
    ...allButtons.map(
      (b) =>
        `| ${b.role} | \`${b.route}\` | ${b.label.replace(/\|/g, "\\|")} | \`${b.selector}\` | ${b.result.replace(/\|/g, "\\|")} |`
    ),
    "",
  ];
  fs.writeFileSync(path.join(QA_DOCS_DIR, "buttons-report.md"), lines.join("\n"), "utf-8");
  console.log(`Wrote docs/qa/buttons-report.md (${allButtons.length} elements, ${errors.length} errors, ${noDelta.length} no-delta).`);
}

