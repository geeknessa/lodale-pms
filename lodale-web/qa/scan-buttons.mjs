import fs from "node:fs";
import path from "node:path";

const SRC_DIR = path.resolve(process.cwd(), "src");
const OUT_FILE = path.resolve(process.cwd(), "..", "docs", "qa", "buttons-report.md");

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(jsx|js)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const files = walk(SRC_DIR);
const findings = [];

for (const file of files) {
  const rel = path.relative(SRC_DIR, file).replace(/\\/g, "/");
  const content = fs.readFileSync(file, "utf-8");
  const lines = content.split(/\r?\n/);

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;
    if (/href\s*=\s*["']#["']/.test(line)) {
      findings.push({ file: rel, line: lineNum, issue: 'href="#"', snippet: line.trim() });
    }
    if (/onClick\s*=\s*\{\s*\(\)\s*=>\s*\{\s*\}\s*\}/.test(line)) {
      findings.push({ file: rel, line: lineNum, issue: "Empty onClick={() => {}}", snippet: line.trim() });
    }
    if (/onClick\s*=\s*\{\s*\(\)\s*=>\s*console\.log/.test(line)) {
      findings.push({ file: rel, line: lineNum, issue: "Console-only onClick", snippet: line.trim() });
    }
  });
}

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
const md = [
  "# Lodale Button & Action Audit Report",
  "",
  `- **Scanned files:** ${files.length}`,
  `- **Static findings:** ${findings.length}`,
  "",
  findings.length === 0
    ? "No static dead buttons (`href=\"#\"`, empty `onClick`, or console-only handlers) were found."
    : "| File | Line | Issue | Snippet |\n|---|---:|---|---|\n" +
    findings.map((f) => `| \`${f.file}\` | ${f.line} | ${f.issue} | \`${f.snippet.replace(/\|/g, "\\|")}\` |`).join("\n"),
  "",
].join("\n");

fs.writeFileSync(OUT_FILE, md, "utf-8");
console.log(`Static button scan complete: ${findings.length} findings across ${files.length} files.`);
for (const f of findings) {
  console.log(`${f.file}:${f.line} [${f.issue}] ${f.snippet}`);
}

