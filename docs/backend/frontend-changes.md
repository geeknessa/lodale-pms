# Frontend Service-Layer Alignment Log (`frontend-changes.md`)

Tracks every change made in `lodale-web/src/` to align with the canonical backend contract (`docs/Lodale_Backend_and_Database_Specification.md` & `docs/backend-contract/openapi.yaml`) per Global Rule 6.

| Stage | File | Change | Reason |
|---|---|---|---|
| **Stage 0** | `lodale-web/.env.example` | Created `.env.example` with variable names and comments only (`VITE_API_BASE_URL`, `VITE_PAYMENTS_PROVIDER`, `VITE_PAYSTACK_PUBLIC_KEY`). | Rule 2 / Rule 6 environment documentation. |
| **Stage 1** | `lodale-web/src/lib/apiClient.js` | Updated error parser to read both canonical nested `{ error: { code, message, details } }` and legacy flat `{ error: string, code }`. | Section 3.2 standard error envelope compatibility across all UI screens. |
