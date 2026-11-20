# Lodale Demo Script: Application -> Lease -> Move-In -> Tenancy Start

## Accounts (Two-Tab Live Sync)
- **Tab 1:** `Landlord (Deji)` (`/dashboard/landlord/home`)
- **Tab 2:** `Manager (Chinedu)` (`/dashboard/manager/home`) or `Tenant (Tunde)` (`/dashboard/tenant/home`)

## Walkthrough Steps
1. **Tenant submits application (`/apply/prop-palm-city`):**
   - Select **Palm City (Unit 3)**, fill employment & guarantor details, submit.
   - Switch to **Tab 1 (Deji)** — bell count & **Applications** sidebar badge update live without reload!
   - Open `/dev/outbox` to show simulated Email + SMS dispatched to Deji & Chinedu.
2. **Manager review (`Chinedu`):**
   - Click the bell notification -> opens `/dashboard/manager/applications?open=<id>`.
   - Note that **Approve** is replaced by **Recommend** because Chinedu has review/shortlist rights without approval/signing rights.
   - Click **Shortlist** & **Recommend**, add an internal team note.
3. **Guarantor verification (`/guarantor/:token`):**
   - Copy the guarantor link from Tunde's Applications page and open `/guarantor/:token` in a new tab.
   - Enter 11-digit NIN -> **Verify NIN** -> sign and submit.
4. **Landlord approval & 72h Offer (`Deji`):**
   - Open the application drawer -> click **Approve & Send Offer**.
   - Switch to **Tunde** -> open **Review & Accept Offer** (`/dashboard/tenant/applications/:id`) showing the 72h countdown & financial breakdown -> **Accept Offer & Review Lease**.
5. **Lease negotiation & signing:**
   - On `/dashboard/tenant/documents`, demonstrate **Request Changes** -> **Deji** revises (`v2`) -> **Tunde** signs -> **Deji** countersigns (`EXECUTED`).
   - Click **Download PDF** -> opens A4 `/documents/lease/:id/print` with `EXECUTED` watermark, amount in words, and `/verify/:code` link.
6. **Move-in payment, handover & tenancy start:**
   - **Tunde** pays the auto-issued move-in invoice on `/dashboard/tenant/receipts` -> opens `/documents/receipt/:id/print` and `/verify/:code`.
   - **Deji** completes the handover checklist on `/dashboard/landlord/documents` -> **Complete Handover & Activate Tenancy** -> Unit becomes `Occupied`, and **Tunde** receives `"Welcome home"`.
7. **Demo Clock (`Avatar Menu -> Demo Tools`):**
   - Demonstrate `+48h` / `+72h` and **Run scheduled jobs now** to trigger automated reminders and 72-hour offer expiry.

