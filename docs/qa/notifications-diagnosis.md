# Notifications System Diagnosis

Generated on: 2026-11-20 (branch `fix/notifications`, baseline `pre-notifications`)

## 1. Evidence & Codebase Audit

Searched all files in `lodale-web/src` for notification producers, consumers, selectors, hooks, layouts, and pages (`hooks/useNotifications.js`, `services/notificationService.js`, `services/reminderService.js`, `lib/notifications/*`, `lib/demoStore/seed.js`, `lib/demoStore/selectors.js`, `lib/mockApi/handlers/*`, `layouts/DashboardLayout.jsx`, `pages/shared/NotificationsPage.jsx`, `pages/dev/OutboxPage.jsx`).

## 2. Faults Checklist (Yes / No + File & Line)

1. **Notifications are static seed data not tied to actions:** **YES (Partially)**
   - *Where:* `lodale-web/src/lib/demoStore/seed.js:1730-1741` (10 hardcoded `notifications` with ad-hoc `type` strings like `"invoice_overdue"`, `"approval"`, `"listing"` and no `eventKey`/`link`/`entityRefs`). Many mock API handlers (`POST /maintenance`, `POST /messages`, `PATCH /admin/listings/:id`, etc.) still do not call `notify()`.
   - *Fix:* Replace static seed notifications with `notify()` calls or seeded history consistent with real entities, and wire `notify()` into every mock API action.

2. **Each page keeps its own copy:** **NO (Consolidated into `demoStore.notifications`)**, though `services/reminderService.js:126,150,191,215,363` still posts ad-hoc `/notifications` payloads directly.
   - *Fix:* Route all notification creation through `src/lib/notifications/index.js`.

3. **Counts computed in two ways:** **YES**
   - *Where:* `lodale-web/src/lib/demoStore/selectors.js:184-205` (`getUnreadNotificationCountsByCategory`) AND `lodale-web/src/hooks/useNotifications.js:15-37` (`computeCategoryCounts`) duplicate category-bucketing logic, while `notificationService.js:10` discards `data.counts` returned by `GET /notifications`. Also `document.title` never shows `(N) Lodale` and bell badge has no `99+` cap.
   - *Fix:* Use ONE selector (`getUnreadNotificationCountsByCategory` in `selectors.js`), return it from `notificationService` / `useNotifications`, cap bell at `99+`, and update `document.title`.

4. **Read state not persisted or not shared between bell, page and badges:** **NO** (shared via `demoStore` + `BroadcastChannel`), though `useNotifications` state was per-hook instance until refreshed.
   - *Fix:* Ensure `markAsRead` / `markAllAsRead` / `deleteNotification` broadcast `lodale_demo_sync` so every mounted `useNotifications` instance updates immediately.

5. **Wrong or missing recipients:** **YES**
   - *Where:* `lodale-web/src/lib/mockApi/handlers/tenantLandlordHandlers.js:796` (`POST /rent/invoice`) writes a raw notification directly instead of `notifyInStore`; maintenance, chat, admin, and review handlers do not emit notifications; external non-users (guarantors, invitees) are not routed exclusively to `outbox`.
   - *Fix:* Centralize recipient resolution in `src/lib/notifications/index.js` with full rules for actors, landlords, scoped/permitted managers, admins, suspended users, and external outbox-only recipients.

6. **Actor notifying themselves:** **NO** (guarded by `actingUserId` in `src/lib/notifications/index.js`), but ad-hoc `POST /notifications` calls (`reminderService.js`) bypass it.
   - *Fix:* Enforce `actingUserId` exclusion inside `notify()` for all events.

7. **Managers receiving events outside their scope or permissions:** **YES (Partial)**
   - *Where:* `src/lib/notifications/index.js:46` checks `m.permissions.includes(requiredPermission)`, which fails when `m.permissions` is an object map (`{ view_applications: true, ... }`) as seeded in `seed.js:1744-1771`!
   - *Fix:* Support both permission object maps and arrays in `resolveRecipients()`, and prefix multi-landlord manager notification titles with the landlord's name (`"Deji Adeyemi: ..."`).

8. **Duplicates from re-renders or double submits:** **YES (Partial)**
   - *Where:* `src/lib/notifications/index.js:76` checks `dedupe_key` only if `dedupeKey` is passed, with no time-window check.
   - *Fix:* Enforce `dedupeKey` + configurable dedupe window in `notify()`.

9. **No update without a page refresh:** **NO** (`BroadcastChannel` + `storage` + 3s poll implemented in `useNotifications.js`), **but** polling does not pause when `document.hidden` is true.
   - *Fix:* Pause 3s polling when `document.visibilityState === "hidden"` and resume on visibility change.

10. **Deep links to deleted or old routes:** **YES (Partial)**
    - *Where:* `DashboardLayout.jsx:104-120` uses fallback routes when `notif.link` is absent, and destination pages (`Maintenance`, `Chat`, `Receipts`, `Listings`) do not all read `?open=<id>` or handle deleted entities.
    - *Fix:* Store structured `link: { route, openId }` (and string `link`) on every notification, handle `?open=<id>` on all target pages, and display `"This item is no longer available"` when deleted.

11. **Templates showing raw variables (`"{{name}}"`, `"undefined"`):** **YES (Risk)**
    - *Where:* `src/lib/notifications/catalog.js` has no strict template renderer or character-length enforcement (60 char title / 140 char body).
    - *Fix:* Add a strict `renderTemplate()` helper that throws in tests on missing variables and falls back safely in production.

12. **Timestamps wrong or not relative:** **YES**
    - *Where:* `DashboardLayout.jsx:444-480` does not show relative timestamps (`"5 min ago"`) on bell items, and `NotificationsPage.jsx:115` only shows `formatDate()`.
    - *Fix:* Add `formatRelativeTime(iso)` using `now()` for recent items (`"Just now"`, `"5 min ago"`, `"2 hr ago"`) alongside `"19 Nov 2026"` for older items.

13. **Time zone or demo-clock bugs:** **YES (Partial)**
    - *Where:* `tenantLandlordHandlers.js` and `seed.js` still have `new Date()` / `Date.now()` in a few handlers (`POST /rent/invoice`, `POST /ratings`, `POST /support`).
    - *Fix:* Use `now()` / `nowIso()` from `src/lib/demoStore/clock.js` everywhere.

14. **Notifications never created for scheduled events:** **YES (Partial)**
    - *Where:* `src/lib/notifications/scheduler.js` only covers 5 jobs and has no persistent `jobs` table (`dueAt`) or automatic job cancellation when the underlying cause is resolved (e.g. invoice paid, application withdrawn).
    - *Fix:* Persist `scheduledJobs` in `demoStore`, enqueue jobs when events occur, cancel jobs on resolution, and run `runDueJobs()` on demo clock advance and window focus.

15. **Bell dropdown not scrollable or clipped on mobile:** **YES**
    - *Where:* `DashboardLayout.jsx:425` uses `absolute right-0 mt-2 w-80`, which clips on 390px viewports instead of becoming a bottom sheet under 640px (`sm:`).
    - *Fix:* Render the bell panel as a fixed bottom sheet on mobile (`<640px`) and popover dropdown on `sm:`+.

16. **Unread badge stuck after reading:** **NO** (updates reactively), **but** missing sidebar badges for `documents`, `managers`, `properties`, and all Admin routes (`users`, `listings`, `reviews`, `support`, `payments`).
    - *Fix:* Wire all role and admin sidebar badges to the single `categoryCounts` selector.

17. **Preferences ignored:** **YES (Partial)**
    - *Where:* `WhatsApp` channel, quiet hours (`21:00–07:00` demo time with `urgent` bypass), chat digest batching (15 min per thread), 20/hr outbound rate limit, and locked `payments`/`security` `in_app` rows are not implemented in `Settings > Notifications` or delivery engine.
    - *Fix:* Implement full preferences matrix UI (`Settings > Notifications`) and delivery rules in `src/lib/notifications/index.js`.

18. **Admin notifications missing:** **YES**
    - *Where:* Admin events (`id_document_review_needed`, `listing_flagged_queue`, `review_flagged_queue`, `support_ticket_new`, `support_ticket_urgent`, `refund_needs_second_admin`, etc.) are not in `catalog.js` or wired.
    - *Fix:* Add all admin events to `catalog.js`, resolve admin recipients, and add sidebar badges on admin routes.

19. **No empty state:** **NO** (`NotificationsPage.jsx` has `EmptyState`), **but** wording should be `"You're all caught up"`.

20. **Polling leaks or intervals not cleaned up:** **NO** (`useEffect` cleanup clears interval and closes `BroadcastChannel`), **but** add `visibilitychange` pause/resume.

21. **Notifications from deleted entities crashing the page:** **YES (Risk)**
    - *Where:* Target pages opening `?open=<id>` assume the item exists or silently ignore missing IDs instead of showing `"This item is no longer available"`.
    - *Fix:* Show a friendly toast/banner `"This item is no longer available"` when `?open=<id>` is missing while still marking the notification read.
