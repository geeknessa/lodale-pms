import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");

const SCAN_DIRS = [
  path.join(repoRoot, "lodale-web/src"),
  path.join(repoRoot, "backend/src"),
];

const ALLOWED = new Set(["©", "®", "™", "₦", "·"]);
const EMOJI_RE =
  /[\p{Extended_Pictographic}\u2600-\u27BF\u2B50\u2190-\u21FF]|\uFE0F/gu;

function scanDir(dir) {
  const hits = [];
  if (!fs.existsSync(dir)) return hits;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (["node_modules", "dist", ".git"].includes(entry.name)) continue;
      hits.push(...scanDir(full));
    } else if (/\.(js|jsx|ts|tsx)$/.test(entry.name)) {
      const lines = fs.readFileSync(full, "utf8").split(/\r?\n/);
      lines.forEach((line, idx) => {
        const matches = (line.match(EMOJI_RE) || []).filter((ch) => !ALLOWED.has(ch));
        if (matches.length > 0) {
          hits.push(`${path.relative(repoRoot, full)}:${idx + 1}: ${matches.join(" ")}`);
        }
      });
    }
  }
  return hits;
}

const allHits = SCAN_DIRS.flatMap(scanDir);
if (allHits.length > 0) {
  console.error(`Found ${allHits.length} disallowed emoji/symbol hit(s):`);
  for (const hit of allHits) console.error(`  ${hit}`);
  process.exit(1);
}

console.log("check:emoji passed (0 disallowed emojis or pictographs).");
