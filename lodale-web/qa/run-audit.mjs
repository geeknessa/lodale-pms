import { spawnSync } from "node:child_process";

const isQuick = process.argv.includes("--quick");
const env = { ...process.env };
if (isQuick) env.QA_QUICK = "1";

const res = spawnSync("npx", ["playwright", "test", "qa/audit.spec.js"], {
  stdio: "inherit",
  shell: true,
  env,
});

process.exit(res.status ?? 1);

