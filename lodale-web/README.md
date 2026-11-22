# Lodale Web (`lodale-web`)

React 19 + Vite + Tailwind v4 frontend for the Lodale property management platform.

## Running Locally (Live Backend Only)

1. **Install dependencies:**
   ```bash
   cd lodale-web
   npm install
   ```
2. **Start the backend (`backend/`) and frontend (`lodale-web/`):**
   ```bash
   # Terminal 1 (from repo root)
   npm --prefix backend run dev

   # Terminal 2 (from repo root)
   npm --prefix lodale-web run dev
   ```
   Open `http://localhost:5173`. The frontend connects directly to the Express API (`VITE_API_BASE_URL`, default `http://localhost:5050/api`) and verifies `GET /api/health` on boot.

3. **Integration test instance (`lodale_it` on port 5174 -> 5051):**
   ```bash
   npm --prefix backend run db:setup:it
   npm --prefix backend run dev:it
   npm --prefix lodale-web run dev:it
   ```
   This runs an isolated empty database (`lodale_it`) without touching `lodale`, `lodale_dev`, or `lodale_test`.

4. **Secrets & Device Reset:**
   - **Never** place `PAYSTACK_SECRET_KEY` or any server secret in `lodale-web/`. Only `VITE_PAYSTACK_PUBLIC_KEY` belongs in the frontend.
   - Visit `/reset` or choose **Sign out and clear this device** from the account menu to clear browser storage (`localStorage`, `sessionStorage`, IndexedDB, caches, service workers, and cookies).

## Automated QA Scripts

```bash
npm run lint             # oxlint (0 warnings / 0 errors)
npm run build            # Vite production bundle
npm run qa:journeys      # J1-J9 cross-role E2E journeys on empty lodale_it
npm run qa:audit:quick   # 390px and 1440px visual/console/overflow audit
npm run qa:audit         # Full viewport & light/dark audit
npm run qa:buttons       # Button/tab interactive crawl
npm run qa:fonts         # Computed font family audit across all routes
```
