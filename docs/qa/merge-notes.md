# Merge Notes: `handover/backend-contract` -> `release/demo-friday`

> **Status:** `handover/backend-contract` is **NOT** merged in this release (`release/demo-friday`) to keep the Friday demo isolated and stable.

## Expected Merge Conflicts

If/when merging `handover/backend-contract` into `release/demo-friday` (or `main`), expect conflicts in the following 4 files:

| File | Conflict Cause | Recommended Resolution |
|---|---|---|
| `lodale-web/src/pages/TenantDashboard/TenantReceipts.jsx` | `release/demo-friday` cleaned unused imports (`AlertTriangle`, `CardContent`, `PreviewTag`, `Switch`) and finalized the demo-ready UI without autopay; `handover/backend-contract` replaced `handleConfirmPayment` and added `getPendingReferences` polling with `paymentService`. | **Keep both cleanly:** keep the cleaned imports & demo-ready UI without autopay from `release/demo-friday`, and adopt the `paymentService` (`initializePayment`, `openPaystackCheckout`, `getPendingReferences`) flow from `handover/backend-contract`. |
| `lodale-web/src/pages/LandlordDashboard/Settings.jsx` | `release/demo-friday` fixed the `notifMatrix` hook dependency warning; `handover/backend-contract` wired `paymentService.listBanks()`, `resolveBankAccount()`, and `savePayoutAccount()` into the Payouts tab. | **Keep both:** keep the `setNotifMatrix` hook fix from `release/demo-friday` AND the `paymentService` Payouts bank/resolve/password flow from `handover/backend-contract`. |
| `lodale-web/src/App.jsx` | `handover/backend-contract` added lazy imports and routes for `/dev/pay/:reference` (`DevPayCheckout`) and `/payments/callback` (`PaymentCallback`). | **Accept `handover/backend-contract` additions** alongside any route/lint updates on `release/demo-friday`. |
| `lodale-web/package.json` | `release/demo-friday` added `"qa:buttons"` and `"qa:fonts"`; `handover/backend-contract` added `"qa:contract"`. | **Keep all three scripts** (`qa:buttons`, `qa:fonts`, `qa:contract`). |

