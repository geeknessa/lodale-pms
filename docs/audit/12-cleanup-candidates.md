# Dead Code and Clutter (`docs/audit/12-cleanup-candidates.md`)

> **Tooling note:** `npx --no-install knip` was attempted and aborted because `knip` is not installed in `node_modules` (installs are prohibited in this read-only audit). All unused/duplicate findings below were verified directly via `git grep` and filesystem inspection.

---

## 1. Files Never Imported

| Path | Why it is a candidate | Risk of removing | Evidence |
|---|---|---|---|
| `web/src/components/layout/index.ts` | Barrel file never imported anywhere; all pages import `Page.tsx`, `Container.tsx`, `PageHeader.tsx`, `Section.tsx` directly. | **Low** | `git grep "components/layout'"` / `"components/layout\""` across `web/src/` returns 0 hits. |
| `shared/src/contracts/files.ts` | Exports `signedUrlResponseSchema` and `SignedUrlResponse`, never imported by `backend/` or `web/`. | **Low** | `git grep "signedUrlResponseSchema\|SignedUrlResponse"` returns only `shared/src/contracts/files.ts` and `shared/src/index.ts`. |
| `backend/uploads/avatar-*.jpg` (9 files) | Orphaned avatar JPEGs; active storage uses `backend/.data/uploads/` and no active `User` model field stores avatars. | **Low** | `git grep "uploads/avatar"` returns 0 hits in `backend/src/` and `web/src/`. |
| `lodale-web/uploads/avatar-*.jpg` (3 files) | Untracked leftover dev avatar uploads (~2.05 MB). | **Low** | Outside all workspaces; not referenced anywhere. |

---

## 2. Unused / Stale Dependencies & Env Vars

- **Dependencies:** All dependencies in `web/package.json`, `backend/package.json`, and `shared/package.json` are actively used by app code, build/lint/test tooling, or `web/scripts/*.ts` (`@axe-core/playwright`, `opentype.js`, `sharp`).
- **Stale Env Vars in `backend/.env`:** `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_CALLBACK_URL`, and `ENABLE_ID_DEMO` exist in `backend/.env` (leftover from legacy/earlier iterations) but are never read by `backend/src/config/env.ts`. Risk: **Low**.
- **Duplicate/Residual Directories:** `.agents/` and `.claude/` contain empty skill directories left over from Windows directory-handle warnings during `git stash`. Risk: **Low**.

---

## 3. Duplicate Components, Logic & Assets

| Path | Why it is a candidate | Risk of removing | Evidence |
|---|---|---|---|
| `lodale-web/` (`src/assets/3d/*` duplicates `public/3d/*`, 36 files, ~147.8 MB total) | Contains two identical 73.9 MB copies of 18 binary `.glb`/`.png` 3D assets from the pre-rebuild `HeroStandCanvas.jsx` (plus `lodale-web/dist/` and `lodale-web/node_modules/`). Not in workspaces or imported by `web/`. | **Low** | `git grep "Binoculars\|Stand.glb\|HeroStandCanvas"` shows 0 references in `web/`, `backend/`, `shared/`. |
| `legacy/` (203 files, incl. `legacy/web/src/assets/skyline_apartment.png` duplicating `legacy/web/public/skyline_apartment.png`) | Pre-rebuild JS app; `legacy/README.md` explicitly states *"Not built, not run, not imported. Deleted after the walkthrough."* | **Low** | Not in `package.json` workspaces; 0 imports from `web/`, `backend/`, or `shared/`. |
| `docs/archive/RentRecord_Proposal_original.pdf` | Superseded historical proposal PDF (`Lodale_PRD_v1.0.md`). | **Low** | Explicitly marked archived/superseded. |

---

## 4. Commented-Out Blocks, `console.log`, `TODO`/`FIXME` & Dev Pages

- **`console.log` statements:**
  - `web/src/` and `shared/src/`: **0** `console.log` calls.
  - `backend/src/`: Only `backend/src/lib/logger.ts:38,40` (console logger wrapper) and `backend/src/services/mailer/console.mailer.ts:11,13` (dev mail logger).
- **`TODO` / `FIXME` notes:**
  - **0** `FIXME` notes in active workspaces.
  - **16** intentional `TODO(launch)` / `TODO(S14)` markers across `backend/src/config/env.ts`, `shared/src/contracts/{admin,identity}.ts`, `web/src/features/landing/*`, `web/src/layouts/SiteFooter.tsx`, `web/src/pages/{About,Contact}.tsx` — all tracked in `docs/launch/content-to-add-before-launch.md` to prevent unverified legal/contact copy from shipping. Risk of removing prematurely: **Medium** (they guard launch checklist items).
- **Dev-only pages (`web/src/routes.tsx`):** `/design` (`Design.tsx`), `/dev/outbox` (`DevOutbox.tsx`), `/dev/pay/:reference` (`DevPaymentSimulator.tsx`) are cleanly gated behind `import.meta.env.DEV` (and backend `/dev/*` behind `NODE_ENV !== 'production'`). Risk: **Low** (keep for dev/demo).

---

## 5. Large Assets (> 100 KB)

| Path | Size | Used? | Risk of removing |
|---|---|---|---|
| `lodale-web/{public,src/assets}/3d/...` (36 files) | **~147.8 MB** (largest: `Main_Normal_DirectX.png` 21.1 MB × 2, `Material_Normal_DirectX.png` 17.1 MB × 2, `Material_Base_color.png` 10.3 MB × 2) | **Unused** | **Low** |
| `lodale-web/uploads/avatar-9af536eb-d495-4eb7-a6ce-245c3f3af5c2.jpg` | **2.05 MB** | **Unused** | **Low** |
| `legacy/web/src/assets/*.png` & `legacy/web/public/*.png` (6 large PNGs) | **~6.56 MB** total (~844 KB–1.0 MB each) | **Legacy** | **Low** |
| `web/public/landing/why-lodale.mp4` & `why-lodale-sm.mp4` | **2,612.6 KB** & **949.4 KB** | **Used** (`WhyVideo.tsx`) | **High** (breaks landing video) |
| `web/public/landing/building.webp` & `cloud-2.webp` | **213.9 KB** & **102.4 KB** | **Used** (`LandingHero.tsx`, `landing.css`) | **High** (breaks landing hero) |

---

## 6. Files Named Like Notes, Backups, Copies, or Temp

- Root workspace folder name is `LODALE-BACKUP` (workspace root), and `legacy/` + `lodale-web/` are pre-rebuild backups/leftovers.
- Untracked archives `lodale-web.7z` and `lodale-web.rar` were moved into `stash@{0}` during the branch merge; no `*copy*`, `*backup*`, or `*temp*` source files exist inside `web/src/`, `backend/src/`, or `shared/src/`.
- `backend/scripts/clean-test-rows.ts` and `backend/.data/outbox/*.json` (53 dev outbox JSONs) are runtime/test cleanup artifacts. Risk of cleaning `.data/outbox/`: **Low**.

