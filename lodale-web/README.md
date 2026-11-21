# Lodale Web (`lodale-web`)

React 19 + Vite + Tailwind v4 frontend for the Lodale property management platform.

## Run the Demo

1. **Install dependencies:**
   ```bash
   cd lodale-web
   npm install
   ```
2. **Start the dev server (`VITE_DATA_MODE=mock`):**
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173`.

3. **Reset demo data:**
   Click your avatar in the top-right corner and choose **Reset demo data**, or run `localStorage.removeItem("lodale_demo_v1")` in browser DevTools and reload.

4. **Demo Accounts (Mock Mode — Password: `Demo@1234`):**

| Role | Name | Email | Notes |
|---|---|---|---|
| Landlord | Deji Adeyemi | `demo-landlord@lodale.demo` | Verified, 4 properties, 9 units, 6 tenants |
| Landlord | Kemi Ogunleye | `demo-landlord-pending@lodale.demo` | ID verification in manual review |
| Manager | Chinedu Okeke | `demo-manager@lodale.demo` | 2 landlords (Deji & Ngozi), ₦50,000 limit |
| Tenant | Babajide Adeyemi | `demo-tenant-babajide@lodale.demo` | Katampe Heights, 1 overdue invoice |
| Tenant | Amina Bello | `demo-tenant-amina@lodale.demo` | Palm City, New · ID Verified |
| Tenant | Tunde Alabi | `demo-tenant-tunde@lodale.demo` | Searching, 5 saved homes, 1 draft + 1 submitted app |
| Admin | System Admin | `demo-admin@lodale.demo` | Full operations console (`/login/admin`) |

5. **Valid Test NINs & Invite Tokens (Mock Mode):**
   - **Valid test NINs:** `12345678901`, `23456789012`, `34567890123`, `45678901234`, `56789012345`, `67890123456`, `11111111111`, `22222222222`, `33333333333`, `44444444444`, `55555555555`, `66666666666`
   - **Invite tokens:** `/invite/mgr-demo` (Manager invite), `/invite/ten-demo` (Tenant invite)

## Modes and reset

Set `VITE_DATA_MODE` in `lodale-web/.env.development` (or `.env`):
- `VITE_DATA_MODE=mock` — Runs the entire app in-browser against `localStorage` (`lodale_demo_v1`) via `src/lib/mockApi/`.
- `VITE_DATA_MODE=live` — Connects `apiClient` to the Express backend (`VITE_API_BASE_URL`, default `http://localhost:5050/api`), verifies `GET /api/health` on boot (showing a full-page retry screen if unreachable with no mock fallback), and hides the Demo Accounts panel.
- **Integration test instance (`lodale_it` on port 5174 -> 5051):** Run `npm --prefix ../backend run db:setup:it` and `npm --prefix ../backend run dev:it` in one terminal, then `npm run dev:it` in `lodale-web/` to launch Vite on `http://localhost:5174` with `VITE_DATA_MODE=live` and `VITE_API_BASE_URL=http://localhost:5051/api` without touching `lodale_dev`.
- **Never** put `PAYSTACK_SECRET_KEY` in any `lodale-web/.env*` file. Only `VITE_PAYSTACK_PUBLIC_KEY` belongs in the frontend.
- **Erase browser data:** Visit `/reset` in your browser or open the top-right avatar menu and click **Sign out and clear this device**. This clears `localStorage`, `sessionStorage`, IndexedDB, caches, service workers, and cookies, then returns to `/login`.

## Automated QA Scripts

```bash
npm run qa:audit:quick   # 390px and 1440px, light theme
npm run qa:audit         # All viewports (360..1440) and light/dark themes
npm run qa:buttons       # Parallel button/tab interactive audit
npm run qa:fonts         # Computed font family audit across all routes
npm run qa:data          # Demo store integrity & consistency
```
