import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, "..");
const viteBin = path.join(WEB_ROOT, "node_modules", "vite", "bin", "vite.js");

const child = spawn(process.execPath, [viteBin, "--port", "5174", ...process.argv.slice(2)], {
  cwd: WEB_ROOT,
  env: {
    ...process.env,
    VITE_DATA_MODE: "live",
    VITE_API_BASE_URL: "http://localhost:5051/api",
    VITE_PAYMENTS_PROVIDER: process.env.VITE_PAYMENTS_PROVIDER || "paystack",
  },
  stdio: "inherit",
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
