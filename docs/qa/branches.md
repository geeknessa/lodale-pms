# Local Git Branches & Recommended Merge Order

> **Release Branch:** `release/clean-system` (tagged `pre-release-clean-system` at start, `clean-system-v1` at completion)  
> **Note:** No branches were merged automatically and nothing has been pushed to any remote.

---

## 1. Branches Already Included in `release/clean-system` (Ancestors of `HEAD`)

All modern build, redesign, backend, notification, migration, and platform-fee branches are **already full ancestors** of `release/clean-system` and do **not** need separate merges:

| Branch | Latest Commit | Summary |
|---|---|---|
| `release/clean-system` | *(current HEAD)* | Full conformance audit, J1–J9 empty-DB journeys, Phase 3 root-cause fixes, Phase 4 quality checks (0 lint warnings, 0 font deviations, 192-check audit), Phase 5 cleanup & `RUNBOOK.md`. |
| `feature/platform-fee` | `683e673` | 3% BigInt kobo fee engine, L0 server-enforced fee disclaimer, Paystack split, offline payment removal (`410`), lease drawer close fix. |
| `fix/migrations` | `9858e59` | Single-source-of-truth `backend/src/db/migrations/`, restored applied checksums, `migration-checksums.json` lockfile. |
| `fix/reset-and-modes` | `388fda4` | Live vs mock mode boundaries, safe `db:reset:dev`, Paystack env handling. |
| `fix/notifications` | `b92676e` | Unified notification dispatcher, bell dropdown, outbox, mobile sheet. |
| `flow/application-lease` | `97e251e` | Application-to-lease frontend flow & demo clock selectors. |
| `backend/build` | `d5061ec` | Full Express + PostgreSQL backend build, NIN sandbox, billing, leases, receipts. |
| `release/demo-friday` | `61eba4f` | Earlier role-based dashboard fixes. |
| `polish/demo-ready` | `a213beb` | 1-row `FilterBar`s, list tables, spotlight tour, focus fixes. |
| `polish/final` | `a70f234` | Mobile overflow fixes and auth showcase. |
| `demo/mock-data` | `7d1d9c4` | Early QA audit harness and mock store. |
| `redesign/manager` | `7a1e1f8` | Property manager workspace & `ActingForContext`. |
| `redesign/admin` | `9c6c30b` | Admin console pages (`AdminOverview`..`AdminSettings`). |
| `redesign/signup` | `533858d` | Multi-step NIMC NIN signup & auth pages. |
| `redesign/tenant` | `f608b97` | Tenant dashboard pages redesign. |
| `redesign/landlord-part2` | `5faf0eb` | Landlord finance, managers, settings, profile. |
| `redesign/landlord-part1` | `8b92016` | Landlord core pages redesign. |
| `redesign/design-system` | `13014c0` | Shared UI primitives & design tokens. |
| `cleanup/react-structure` | `bc55f68` | Initial React structure & `database/` folder cleanup. |
| `cleanup/safe-fixes` | `1654173` | Pre-cleanup audit snapshot. |
| `code-cleaning` | `720e829` | Early dead-code cleanup. |
| `uiupdates` | `ddaecbf` | Early dark-mode color classes. |

---

## 2. Unmerged / Diverged Branches (Not Ancestors of `release/clean-system`)

| Branch | Ahead of `HEAD` | Behind `HEAD` | Status / Recommendation |
|---|---:|---:|---|
| `main` | 3 (`3c77856`, `6843e3f`, `78f339e`) | 132 | Base branch. Its 3 commits are older pre-redesign changes (legacy `AdminDashboard.jsx`, `LandlordDashboard.jsx`, `propertyVerificationService.js`) that were superseded by `redesign/*`, `backend/build`, and `release/clean-system`. |
| `handover/backend-contract` | 5 | 40 | Historical contract-design branch (`docs/backend-contract/*` and early Paystack stubs). Already superseded by `backend/build`, `feature/platform-fee`, and `release/clean-system`. **Do not merge; archive or delete after release.** |
| `backup-phase1` | 6 | 132 | Legacy snapshot before redesign. **Archive / do not merge.** |
| `redesign/tenant-dashboard` | 307 | 101 | Early superseded tenant dashboard branch. **Archive / do not merge.** |
| `admin.vic` | 16 | 171 | Early admin prototype. **Archive / do not merge.** |
| `new.ui` | 1 | 181 | Early hero prototype. **Archive / do not merge.** |
| `old-version-fix` | 1 | 183 | Legacy hotfix. **Archive / do not merge.** |
| `Landlord/Tenant-Dashboard` | 5 | 188 | Legacy monolith dashboard. **Archive / do not merge.** |

---

## 3. Recommended Merge Order into `main`

Because every active feature branch (`backend/build` -> `flow/application-lease` -> `fix/notifications` -> `fix/reset-and-modes` -> `fix/migrations` -> `feature/platform-fee`) is already linearly included inside `release/clean-system`, you only need **one** merge into `main`:

```bash
# 1. Inspect the 3 older commits on main before merging (confirm nothing unique is needed)
git log --oneline release/clean-system..main

# 2. Tag current main as a safety backup before merging
git tag backup-main-pre-clean-system main

# 3. Switch to main and merge release/clean-system (preferring release/clean-system on any legacy file conflicts)
git checkout main
git merge --no-ff -X theirs release/clean-system -m "Merge release/clean-system (clean-system-v1) into main"

# 4. Verify lint, build, and migration checksum tests on main
node --test backend/tests/fees.test.js backend/tests/migrationChecksums.test.js
npm --prefix lodale-web run lint
npm --prefix lodale-web run build

# 5. (Optional) Push main and tag clean-system-v1 once reviewed
# git push origin main --follow-tags
```
