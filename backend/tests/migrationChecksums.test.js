import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CHECKSUM_LOCKFILE,
  MIGRATIONS_DIR,
  listMigrationFiles,
  sha256,
  verifyLockfileDrift,
} from "../src/db/migrate.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

test("Canonical migration directory exists and lockfile has no drift", () => {
  assert.ok(fs.existsSync(MIGRATIONS_DIR), "backend/src/db/migrations directory must exist");
  assert.ok(fs.existsSync(CHECKSUM_LOCKFILE), "docs/backend/migration-checksums.json must exist");

  const lockData = JSON.parse(fs.readFileSync(CHECKSUM_LOCKFILE, "utf8"));
  const locked = lockData.migrations || {};
  const files = listMigrationFiles();

  assert.ok(files.length >= 14, `Expected at least 14 migration files, found ${files.length}`);

  for (const [filename, expectedChecksum] of Object.entries(locked)) {
    const fullPath = path.join(MIGRATIONS_DIR, filename);
    assert.ok(
      fs.existsSync(fullPath),
      `Committed migration "${filename}" listed in migration-checksums.json is missing from backend/src/db/migrations/`
    );
    const actualChecksum = sha256(fs.readFileSync(fullPath, "utf8"));
    assert.equal(
      actualChecksum,
      expectedChecksum,
      `Checksum drift detected on committed migration "${filename}". Applied migrations must NEVER be edited.`
    );
  }

  for (const filename of files) {
    assert.ok(
      Boolean(locked[filename]),
      `Migration file "${filename}" in backend/src/db/migrations/ is not registered in docs/backend/migration-checksums.json`
    );
  }

  const check = verifyLockfileDrift();
  assert.equal(check.ok, true, `verifyLockfileDrift failed: ${JSON.stringify(check.drifted)}`);
});

test("Single source of truth: duplicate database/migrations/*.sql directory has no active SQL files", () => {
  const dupDir = path.join(REPO_ROOT, "database", "migrations");
  if (fs.existsSync(dupDir)) {
    const sqlFiles = fs.readdirSync(dupDir).filter((f) => f.endsWith(".sql"));
    assert.equal(
      sqlFiles.length,
      0,
      `Duplicate .sql files found in database/migrations/: ${sqlFiles.join(", ")}. Canonical migrations must live only in backend/src/db/migrations/.`
    );
  }
});
