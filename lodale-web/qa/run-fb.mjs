import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const mode = process.argv[2] || "both";
const fragmentsDir = path.resolve(process.cwd(), "test-results", "fb-fragments");
fs.rmSync(fragmentsDir, { recursive: true, force: true });
fs.mkdirSync(fragmentsDir, { recursive: true });

const env = { ...process.env, QA_FB_MODE: mode };
const res = spawnSync(
  process.platform === "win32" ? "npx.cmd" : "npx",
  ["playwright", "test", "qa/fonts-and-buttons.spec.js", "--workers=4"],
  { stdio: "inherit", env, shell: process.platform === "win32" }
);

const agg = spawnSync(process.execPath, ["qa/aggregate-reports.mjs"], {
  stdio: "inherit",
  env,
});

process.exit(res.status || agg.status || 0);

