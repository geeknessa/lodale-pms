# Notifications System Diagnosis

Generated on: 2026-11-20 (branch `flow/application-lease`, baseline `pre-flow`)

## Observed Behavior (Code Inspection + Two-Tab Playwright Check)

We inspected `src/hooks/useNotifications.js`, `src/layouts/DashboardLayout.jsx`, `src/services/notificationService.js`, and `src/lib/mockApi/handlers/tenantLandlordHandlers.js`, and ran a two-tab Playwright diagnostic (`Landlord (Deji)` + `Tenant (Tunde)` sharing `lodale_demo_v1` in `localStorage`).

### Exact Faults Found

1. **No cross-tab live sync (`src/hooks/useNotifications.js`)**
   - `useNotifications` only polls `notificationService.getMyNotifications()` every `15000ms` (`pollMs = 15000`).
   - There is no `BroadcastChannel` or `window.addEventListener("storage", ...)` listener, so actions performed in one tab (e.g., tenant submitting an application) do not immediately update another open tab (landlord/manager).

2. **Sidebar badge misattribution & missing category badges (`src/layouts/DashboardLayout.jsx:238`)**
   - `DashboardLayout` renders `unreadCount` (the *total* notification unread count across all categories) on the **Chat** sidebar navigation item (`item.id === "chat"`).
   - `Applications`, `Maintenance`, and `Receipts` sidebar links have no unread badges at all.

3. **Scoped managers are excluded from notifications (`src/lib/mockApi/handlers/tenantLandlordHandlers.js:157`)**
   - `POST /applications` only pushes a notification for `prop.landlord_id`. Assigned property managers (e.g., Chinedu, who manages 2 of Deji's properties) receive `0` notifications when events occur on their scoped properties.
   - No centralized notification catalog, deduplication, user preference filtering, or snooze/outbox tracking exists.

4. **Missing Bell Dropdown features (`src/layouts/DashboardLayout.jsx:385-419`)**
   - Notifications are rendered as a flat list (`notifications.slice(0, 8)`), with no **Today** / **Earlier** grouping.
   - There is no **"View all"** link inside the bell dropdown, and no `/dashboard/{role}/notifications` full notifications center page.

5. **No deep-linking (`?open=<id>`) on notification click (`src/layouts/DashboardLayout.jsx:82-97`)**
   - `handleNotificationClick` only navigates to generic routes (`/dashboard/landlord/maintenance`, `/dashboard/landlord/applications`, etc.) without `?open=<id>`, and target pages do not auto-open the referenced item/drawer.

6. **No simulated Outbox, Notification Preferences enforcement, Demo Clock (`now()`), or Scheduled Jobs**
   - There is no `outbox` collection or `/dev/outbox` viewer for simulated email/SMS/push messages.
   - Selectors and mock handlers call `Date.now()` / `new Date()` directly instead of a central demo clock `now()`, making time-dependent reminders and expirations untestable in demos.

