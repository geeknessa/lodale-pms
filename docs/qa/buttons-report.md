# Lodale Buttons & Interactive Controls Report

- **Generated:** 2026-11-22T06:03:08.472Z
- **Total elements checked:** 147
- **Errors:** 3
- **No DOM delta (review):** 43

| Role | Page | Element Text | Selector | Result |
|---|---|---|---|---|
| admin | `/admin/audit-log` | Export CSV | `main button:visible, main [role='tab']:visible >> nth=0` | Triggered (no DOM delta) |
| admin | `/admin/audit-log` | Any dates | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| admin | `/admin/audit-log` | Last 7 days | `main button:visible, main [role='tab']:visible >> nth=2` | Interactive (UI/Route changed) |
| admin | `/admin/audit-log` | Previous page | `main button:visible, main [role='tab']:visible >> nth=3` | Intentionally disabled |
| admin | `/admin/listings` | All listings 0 | `main button:visible, main [role='tab']:visible >> nth=0` | Triggered (no DOM delta) |
| admin | `/admin/listings` | Flagged for review 0 | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| admin | `/admin/listings` | More | `main button:visible, main [role='tab']:visible >> nth=2` | Interactive (UI/Route changed) |
| admin | `/admin/payments` | Export CSV | `main button:visible, main [role='tab']:visible >> nth=0` | Triggered (no DOM delta) |
| admin | `/admin/payments` | Transactions 0 | `main button:visible, main [role='tab']:visible >> nth=1` | Triggered (no DOM delta) |
| admin | `/admin/payments` | Payouts 0 | `main button:visible, main [role='tab']:visible >> nth=2` | Triggered (no DOM delta) |
| admin | `/admin/payments` | Disputes & Refunds 0 | `main button:visible, main [role='tab']:visible >> nth=3` | Triggered (no DOM delta) |
| admin | `/admin/profile` | (icon button) | `main button:visible, main [role='tab']:visible >> nth=0` | Intentionally disabled |
| admin | `/admin/profile` | Save Profile | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| admin | `/admin/settings` | Listing rules | `main button:visible, main [role='tab']:visible >> nth=0` | Triggered (no DOM delta) |
| admin | `/admin/settings` | Verification | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| admin | `/admin/settings` | Fees | `main button:visible, main [role='tab']:visible >> nth=2` | Interactive (UI/Route changed) |
| admin | `/admin/settings` | Payment partner | `main button:visible, main [role='tab']:visible >> nth=3` | Interactive (UI/Route changed) |
| admin | `/admin/settings` | Templates and legal | `main button:visible, main [role='tab']:visible >> nth=4` | Interactive (UI/Route changed) |
| admin | `/admin/settings` | Admin roles | `main button:visible, main [role='tab']:visible >> nth=5` | Interactive (UI/Route changed) |
| admin | `/admin/settings` | Recycle Bin | `main button:visible, main [role='tab']:visible >> nth=6` | Interactive (UI/Route changed) |
| admin | `/admin/settings` | Require ID-verified landlord | `main button:visible, main [role='tab']:visible >> nth=7` | Interactive (UI/Route changed) |
| admin | `/admin/settings` | Require ownership proof | `main button:visible, main [role='tab']:visible >> nth=8` | Interactive (UI/Route changed) |
| admin | `/admin/settings` | Remove wire transfer only | `main button:visible, main [role='tab']:visible >> nth=9` | Interactive (UI/Route changed) |
| admin | `/admin/users` | Needs ID review (0) | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/applications` | All (1) | `main button:visible, main [role='tab']:visible >> nth=0` | Triggered (no DOM delta) |
| landlord | `/dashboard/landlord/applications` | New (0) | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/applications` | New (0) | `main button:visible, main [role='tab']:visible >> nth=2` | Triggered (no DOM delta) |
| landlord | `/dashboard/landlord/applications` | Under Review (0) | `main button:visible, main [role='tab']:visible >> nth=3` | Triggered (no DOM delta) |
| landlord | `/dashboard/landlord/applications` | Shortlisted (0) | `main button:visible, main [role='tab']:visible >> nth=4` | Triggered (no DOM delta) |
| landlord | `/dashboard/landlord/applications` | Offer / Lease (1) | `main button:visible, main [role='tab']:visible >> nth=5` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/applications` | Closed (0) | `main button:visible, main [role='tab']:visible >> nth=6` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/applications` | View Properties | `main button:visible, main [role='tab']:visible >> nth=7` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/applications` | Reject | `main button:visible, main [role='tab']:visible >> nth=8` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/documents` | Upload Custom Lease | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/documents` | Create Lease | `main button:visible, main [role='tab']:visible >> nth=1` | Error: locator.click: Timeout 2500ms exceeded. |
| landlord | `/dashboard/landlord/documents` | Leases 1 | `main button:visible, main [role='tab']:visible >> nth=2` | Triggered (no DOM delta) |
| landlord | `/dashboard/landlord/documents` | Other Documents 0 | `main button:visible, main [role='tab']:visible >> nth=3` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/finance/performance` | Export | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/finance/performance` | Export CSV | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/finance/performance` | Property | `main button:visible, main [role='tab']:visible >> nth=2` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/finance/performance` | Income | `main button:visible, main [role='tab']:visible >> nth=3` | Triggered (no DOM delta) |
| landlord | `/dashboard/landlord/finance/performance` | Collection Rate | `main button:visible, main [role='tab']:visible >> nth=4` | Triggered (no DOM delta) |
| landlord | `/dashboard/landlord/finance/performance` | Occupancy | `main button:visible, main [role='tab']:visible >> nth=5` | Triggered (no DOM delta) |
| landlord | `/dashboard/landlord/finance/performance` | Open Issues | `main button:visible, main [role='tab']:visible >> nth=6` | Triggered (no DOM delta) |
| landlord | `/dashboard/landlord/finance/receipts` | Export CSV | `main button:visible, main [role='tab']:visible >> nth=0` | Triggered (no DOM delta) |
| landlord | `/dashboard/landlord/finance/receipts` | Generate Invoice | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/finance/receipts` | Invoices 1 | `main button:visible, main [role='tab']:visible >> nth=2` | Triggered (no DOM delta) |
| landlord | `/dashboard/landlord/finance/receipts` | Receipts 0 | `main button:visible, main [role='tab']:visible >> nth=3` | Error: locator.click: Timeout 2500ms exceeded. |
| landlord | `/dashboard/landlord/finance/receipts` | Any dates | `main button:visible, main [role='tab']:visible >> nth=4` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/finance/receipts` | Last 7 days | `main button:visible, main [role='tab']:visible >> nth=5` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/home` | Fees and payouts | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/home` | Snooze Overdue rent | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/maintenance` | Requests 0 | `main button:visible, main [role='tab']:visible >> nth=0` | Triggered (no DOM delta) |
| landlord | `/dashboard/landlord/maintenance` | Recurring Services 0 | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/managers` | Add Manager | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/profile` | Preview as tenant sees it | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/properties` | Add Property | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/properties` | Grid view | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/properties` | List view | `main button:visible, main [role='tab']:visible >> nth=2` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/properties` | Property | `main button:visible, main [role='tab']:visible >> nth=3` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/properties` | City | `main button:visible, main [role='tab']:visible >> nth=4` | Triggered (no DOM delta) |
| landlord | `/dashboard/landlord/properties` | Rent | `main button:visible, main [role='tab']:visible >> nth=5` | Triggered (no DOM delta) |
| landlord | `/dashboard/landlord/settings` | Account | `main button:visible, main [role='tab']:visible >> nth=0` | Triggered (no DOM delta) |
| landlord | `/dashboard/landlord/settings` | Verification | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/settings` | Notifications | `main button:visible, main [role='tab']:visible >> nth=2` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/settings` | Rent Rules | `main button:visible, main [role='tab']:visible >> nth=3` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/settings` | Fees and payouts | `main button:visible, main [role='tab']:visible >> nth=4` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/settings` | Invoice Branding | `main button:visible, main [role='tab']:visible >> nth=5` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/settings` | Appearance | `main button:visible, main [role='tab']:visible >> nth=6` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/settings` | Privacy & Data | `main button:visible, main [role='tab']:visible >> nth=7` | Interactive (UI/Route changed) |
| landlord | `/dashboard/landlord/settings` | Download | `main button:visible, main [role='tab']:visible >> nth=8` | Triggered (no DOM delta) |
| landlord | `/dashboard/landlord/settings` | Delete | `main button:visible, main [role='tab']:visible >> nth=9` | Intentionally disabled |
| landlord | `/dashboard/landlord/tenants` | View Applications | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/applications` | All (1) | `main button:visible, main [role='tab']:visible >> nth=0` | Triggered (no DOM delta) |
| manager | `/dashboard/manager/applications` | New (0) | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/applications` | New (0) | `main button:visible, main [role='tab']:visible >> nth=2` | Triggered (no DOM delta) |
| manager | `/dashboard/manager/applications` | Under Review (0) | `main button:visible, main [role='tab']:visible >> nth=3` | Triggered (no DOM delta) |
| manager | `/dashboard/manager/applications` | Shortlisted (0) | `main button:visible, main [role='tab']:visible >> nth=4` | Triggered (no DOM delta) |
| manager | `/dashboard/manager/applications` | Offer / Lease (1) | `main button:visible, main [role='tab']:visible >> nth=5` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/applications` | Closed (0) | `main button:visible, main [role='tab']:visible >> nth=6` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/applications` | View Properties | `main button:visible, main [role='tab']:visible >> nth=7` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/chat` | Lodale Support Ask Lodale support anything | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/finance/performance` | Export | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/finance/performance` | Export CSV | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/finance/receipts` | Export CSV | `main button:visible, main [role='tab']:visible >> nth=0` | Triggered (no DOM delta) |
| manager | `/dashboard/manager/finance/receipts` | Generate Invoice | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/finance/receipts` | Invoices 1 | `main button:visible, main [role='tab']:visible >> nth=2` | Triggered (no DOM delta) |
| manager | `/dashboard/manager/finance/receipts` | Receipts 0 | `main button:visible, main [role='tab']:visible >> nth=3` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/finance/receipts` | Any dates | `main button:visible, main [role='tab']:visible >> nth=4` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/finance/receipts` | Last 7 days | `main button:visible, main [role='tab']:visible >> nth=5` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/home` | View all | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/maintenance` | Requests 0 | `main button:visible, main [role='tab']:visible >> nth=0` | Triggered (no DOM delta) |
| manager | `/dashboard/manager/maintenance` | Recurring Services 0 | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/settings` | Account | `main button:visible, main [role='tab']:visible >> nth=0` | Triggered (no DOM delta) |
| manager | `/dashboard/manager/settings` | Verification | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/settings` | Notifications (Per Property) | `main button:visible, main [role='tab']:visible >> nth=2` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/settings` | Appearance | `main button:visible, main [role='tab']:visible >> nth=3` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/settings` | Privacy & Data | `main button:visible, main [role='tab']:visible >> nth=4` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/settings` | Send me a test notification | `main button:visible, main [role='tab']:visible >> nth=5` | Error: locator.click: Timeout 2500ms exceeded. |
| manager | `/dashboard/manager/settings` | Save Preferences | `main button:visible, main [role='tab']:visible >> nth=6` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/settings` | Quiet Hours | `main button:visible, main [role='tab']:visible >> nth=7` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/settings` | Chat Digest Batching | `main button:visible, main [role='tab']:visible >> nth=8` | Interactive (UI/Route changed) |
| manager | `/dashboard/manager/settings` | Play a sound for new notifications | `main button:visible, main [role='tab']:visible >> nth=9` | Interactive (UI/Route changed) |
| public | `/forgot-password` | Send Reset Link | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| public | `/login` | Show password | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| public | `/login` | Sign In | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| public | `/signup` | Tenant | `main button:visible, main [role='tab']:visible >> nth=0` | Triggered (no DOM delta) |
| public | `/signup` | Landlord | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| public | `/signup` | Continue | `main button:visible, main [role='tab']:visible >> nth=2` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/applications` | New Application | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/applications` | Drafts 0 | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/applications` | Submitted 0 | `main button:visible, main [role='tab']:visible >> nth=2` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/applications` | Approved 1 | `main button:visible, main [role='tab']:visible >> nth=3` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/applications` | Rejected 0 | `main button:visible, main [role='tab']:visible >> nth=4` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/applications` | Search Homes | `main button:visible, main [role='tab']:visible >> nth=5` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/chat` | Lodale Support Ask Lodale support anything | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/documents` | Upload Document | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/documents` | Lease 1 | `main button:visible, main [role='tab']:visible >> nth=1` | Triggered (no DOM delta) |
| tenant | `/dashboard/tenant/documents` | Inspection Reports 0 | `main button:visible, main [role='tab']:visible >> nth=2` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/documents` | My Uploads 0 | `main button:visible, main [role='tab']:visible >> nth=3` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/documents` | Upload Document | `main button:visible, main [role='tab']:visible >> nth=4` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/maintenance` | New Request | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/maintenance` | All (0) | `main button:visible, main [role='tab']:visible >> nth=1` | Triggered (no DOM delta) |
| tenant | `/dashboard/tenant/maintenance` | Open (0) | `main button:visible, main [role='tab']:visible >> nth=2` | Triggered (no DOM delta) |
| tenant | `/dashboard/tenant/maintenance` | In Progress (0) | `main button:visible, main [role='tab']:visible >> nth=3` | Triggered (no DOM delta) |
| tenant | `/dashboard/tenant/maintenance` | Resolved (0) | `main button:visible, main [role='tab']:visible >> nth=4` | Triggered (no DOM delta) |
| tenant | `/dashboard/tenant/maintenance` | Closed (0) | `main button:visible, main [role='tab']:visible >> nth=5` | Triggered (no DOM delta) |
| tenant | `/dashboard/tenant/maintenance` | New Request | `main button:visible, main [role='tab']:visible >> nth=6` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/profile` | Preview as a landlord sees it | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/receipts` | Pay securely through Lodale | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/receipts` | To Pay 1 | `main button:visible, main [role='tab']:visible >> nth=1` | Triggered (no DOM delta) |
| tenant | `/dashboard/tenant/receipts` | Paid 0 | `main button:visible, main [role='tab']:visible >> nth=2` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/search` | Save Search | `main button:visible, main [role='tab']:visible >> nth=0` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/search` | Results 1 | `main button:visible, main [role='tab']:visible >> nth=1` | Triggered (no DOM delta) |
| tenant | `/dashboard/tenant/search` | Saved 0 | `main button:visible, main [role='tab']:visible >> nth=2` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/search` | Saved Searches 0 | `main button:visible, main [role='tab']:visible >> nth=3` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/search` | Save Search | `main button:visible, main [role='tab']:visible >> nth=4` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/settings` | Account | `main button:visible, main [role='tab']:visible >> nth=0` | Triggered (no DOM delta) |
| tenant | `/dashboard/tenant/settings` | Verification | `main button:visible, main [role='tab']:visible >> nth=1` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/settings` | Notifications | `main button:visible, main [role='tab']:visible >> nth=2` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/settings` | Payment methods | `main button:visible, main [role='tab']:visible >> nth=3` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/settings` | Appearance | `main button:visible, main [role='tab']:visible >> nth=4` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/settings` | Privacy & Data | `main button:visible, main [role='tab']:visible >> nth=5` | Interactive (UI/Route changed) |
| tenant | `/dashboard/tenant/settings` | Download | `main button:visible, main [role='tab']:visible >> nth=6` | Triggered (no DOM delta) |
| tenant | `/dashboard/tenant/settings` | Delete | `main button:visible, main [role='tab']:visible >> nth=7` | Intentionally disabled |
| tenant | `/dashboard/tenant/settings` | Send me a test notification | `main button:visible, main [role='tab']:visible >> nth=8` | Triggered (no DOM delta) |
| tenant | `/dashboard/tenant/settings` | Save Preferences | `main button:visible, main [role='tab']:visible >> nth=9` | Interactive (UI/Route changed) |
