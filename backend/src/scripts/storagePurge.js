import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { STORAGE_LOCAL_DIR, LEGACY_DATA_UPLOADS_DIR } from "../services/storageService.js";

if (process.env.NODE_ENV === "production") {
  console.error("[storage:purge] Refusing to purge storage in production.");
  process.exit(1);
}

const confirmFlag = process.argv.includes("--confirm");
if (!confirmFlag) {
  console.error("Usage: npm run storage:purge -- --confirm");
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const backupRoot = path.join(os.homedir(), "lodale-backups", `storage-backup-${stamp}`);
fs.mkdirSync(backupRoot, { recursive: true });

for (const [label, dir] of [
  ["uploads", STORAGE_LOCAL_DIR],
  ["legacy-data-uploads", LEGACY_DATA_UPLOADS_DIR],
]) {
  if (fs.existsSync(dir)) {
    const dest = path.join(backupRoot, label);
    fs.cpSync(dir, dest, { recursive: true });
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    console.log(`[storage:purge] Backed up ${dir} -> ${dest} and emptied.`);
  }
}
console.log("[storage:purge] Complete.");
