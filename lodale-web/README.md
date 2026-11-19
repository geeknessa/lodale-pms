# Lodale Web (`lodale-web`)

React 19 + Vite + Tailwind v4 frontend for the Lodale property management platform.

## Data Mode (`VITE_DATA_MODE`)

Set `VITE_DATA_MODE` in `lodale-web/.env.development` (or `.env`):

- `VITE_DATA_MODE=mock` — Runs the entire app in-browser against a persistent `localStorage` demo store (`lodale_demo_v1`) via `src/lib/mockApi/`. No backend server is required.
- `VITE_DATA_MODE=live` — Connects `apiClient` to the real Express backend (`VITE_API_BASE_URL`, default `http://localhost:5050/api`). None of the demo code runs, and the Demo Accounts panel is hidden.

## Demo Accounts (Mock Mode Only)

All demo accounts share the password **`Demo@1234`**:

| Role | Name | Email | Notes |
|---|---|---|---|
| Landlord | Deji Adeyemi | `demo-landlord@lodale.demo` | Verified, 4 properties, 9 units, 6 tenants |
| Landlord | Kemi Ogunleye | `demo-landlord-pending@lodale.demo` | ID verification in manual review |
| Manager | Chinedu Okeke | `demo-manager@lodale.demo` | 2 landlords (Deji & Ngozi), ₦50,000 limit |
| Tenant | Babajide Adeyemi | `demo-tenant-babajide@lodale.demo` | Katampe Heights, 1 overdue invoice |
| Tenant | Amina Bello | `demo-tenant-amina@lodale.demo` | Palm City, New · ID Verified |
| Tenant | Tunde Alabi | `demo-tenant-tunde@lodale.demo` | Searching, 5 saved homes, 1 draft + 1 submitted app |
| Admin | System Admin | `demo-admin@lodale.demo` | Full operations console (`/login/admin`) |

## Invite Tokens & Test NINs (Mock Mode)

- **Invite tokens:** `/invite/mgr-demo` (Manager invite), `/invite/ten-demo` (Tenant invite)
- **Valid test NINs:** `12345678901`, `23456789012`, `34567890123`, `45678901234`, `56789012345`, `67890123456`, `11111111111`, `22222222222`, `33333333333`, `44444444444`, `55555555555`, `66666666666`

## Automated Browser Audit (Playwright)

```bash
npm run qa:audit:quick   # 390px and 1440px, light theme
npm run qa:audit         # All viewports (360..1440) and light/dark themes
```
