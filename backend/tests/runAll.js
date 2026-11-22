import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, "..");

// Deterministic sequential execution so DB-backed tests sharing lodale_it never collide
const ORDERED_TESTS = [
  "tests/fees.test.js",
  "tests/migrationChecksums.test.js",
  "tests/productionGuards.test.js",
  "tests/stage1Auth.test.js",
  "tests/stage2ListingsLeases.test.js",
  "tests/stage3Payments.test.js",
  "tests/stage4ManagersAdmin.test.js",
  "tests/stage5LiveEndpoints.test.js",
  "tests/platformFee.test.js",
  "tests/contract.test.js",
];

// Include any newly added *.test.js files not yet in ORDERED_TESTS (excluding legacy jest-only files)
const LEGACY_JEST_FILES = new Set([
  "autoApproval.test.js",
  "autoApprovalDelay.test.js",
  "e2eApiAutoApproval.test.js",
]);

const discovered = fs
  .readdirSync(__dirname)
  .filter((f) => f.endsWith(".test.js") && !LEGACY_JEST_FILES.has(f))
  .map((f) => `tests/${f}`)
  .sort();

const queue = [
  ...ORDERED_TESTS.filter((f) => fs.existsSync(path.join(backendDir, f))),
  ...discovered.filter((f) => !ORDERED_TESTS.includes(f)),
];

const filterArg = process.argv.slice(2).find((a) => !a.startsWith("--"));
const finalQueue = filterArg ? queue.filter((f) => f.includes(filterArg)) : queue;

let failed = 0;
for (const testFile of finalQueue) {
  console.log(`\n=== Running ${testFile} ===`);
  const res = spawnSync(process.execPath, ["--test", testFile], {
    cwd: backendDir,
    stdio: "inherit",
    env: { ...process.env, NODE_ENV: "test" },
  });
  if (res.status !== 0) {
    failed++;
    console.error(`[FAIL] ${testFile} exited with code ${res.status}`);
    break;
  }
}

if (failed > 0) {
  process.exit(1);
}
console.log(`\n[PASS] Completed ${finalQueue.length} test file(s) cleanly on lodale_it.`);
