# Notifications Backend Contract

## 1. Endpoints

| Method | Path | Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/notifications` | All authenticated | Cursor-paginated feed (`?cursor=&limit=&category=&unread=true&since=ISO`). Returns `{ notifications, nextCursor, counts }`. |
| `GET` | `/notifications/unread-counts` | All authenticated | Returns `{ total, applications, leases, receipts, payments, maintenance, chat, managers, properties, users, listings, reviews, support, security, system }`. |
| `POST` | `/notifications/:id/read` | All authenticated | Marks one notification as read; returns `{ success, readAt, counts }`. (`PATCH /notifications/:id/read` supported as alias.) |
| `POST` | `/notifications/read-all` | All authenticated | Marks all unread notifications for the user as read; returns `{ success, counts }`. |
| `DELETE` | `/notifications/:id` | All authenticated | Soft-deletes a notification (`deletedAt`). |
| `GET` | `/notifications/preferences` | All authenticated | Returns `{ quietHoursEnabled, quietStartHour, quietEndHour, chatDigest, matrix }`. |
| `PUT` | `/notifications/preferences` | All authenticated | Updates preferences; enforces `in_app = true` on `payments`, `security`, and `receipts`. |
| `POST` | `/notifications/snooze` | All authenticated | Body: `{ notificationId, untilIso }` or `{ category, untilIso }`. |
| `GET` | `/events` | All authenticated | Server-Sent Events (SSE) stream (`?since=ISO`) with 3s polling fallback on `GET /notifications?since=`. |
| `POST` | `/notifications/test` | All authenticated | Dispatches a test notification across all enabled channels for the caller. |
| `GET` | `/admin/notifications/templates` | `admin` | Lists notification catalog templates. |
| `GET` | `/admin/notifications/outbox` | `admin` | Lists delivery log (`notification_deliveries`) filterable by channel, status, and recipient. |

## 2. Data Model

- **`notifications`**: `id`, `recipient_id`, `category`, `event_key`, `title` (<= 60 chars), `body` (<= 140 chars), `link_route`, `link_open_id`, `entity_refs` (JSONB), `priority` (`normal` | `high` | `urgent`), `dedupe_key`, `created_at`, `read_at`, `deleted_at`, `snoozed_until`.
- **`notification_deliveries`**: `id`, `notification_id`, `channel` (`in_app` | `email` | `sms` | `whatsapp`), `recipient_contact`, `subject`, `body`, `link`, `status` (`queued` | `sent` | `failed` | `skipped_by_preference` | `skipped_quiet_hours` | `batched_digest` | `rate_limited`), `sent_at`.
- **`notification_preferences`**: `user_id`, `quiet_hours_enabled`, `quiet_start_hour`, `quiet_end_hour`, `chat_digest`, `matrix` (JSONB `category -> channel -> boolean`).
- **`notification_templates`**: `event_key`, `locale`, `category`, `priority`, `channels`, `title_template`, `body_template`.
- **`scheduled_jobs`**: `id`, `event_key`, `payload` (JSONB), `options` (JSONB), `due_at`, `cancel_on_entity_id`, `status` (`pending` | `completed` | `cancelled`), `created_at`.

## 3. Delivery, Throttling & Scheduler Rules

1. **Recipient resolution:** Never notify `actingUserId`; exclude suspended/deleted users; managers only receive events for properties in their scope where their permission map grants `requiredPermission` (multi-landlord managers receive `"<Landlord Name>: "` prefix); landlords never receive manager-tenant chat notifications; external contacts (guarantors, invitees) receive outbox-only deliveries.
2. **Quiet hours (21:00–07:00):** Hold non-urgent `sms` and `whatsapp` deliveries (`skipped_quiet_hours` / `queued`); `urgent` priority bypasses quiet hours.
3. **Chat digest:** Batch `message_received` email/SMS notifications per `(recipient_id, thread_id)` to at most 1 outbound message per 15 minutes.
4. **Rate limit:** Max 20 outbound (`email`/`sms`/`whatsapp`) deliveries per user per rolling hour.
5. **Dedupe:** Suppress duplicate notifications matching `(event_key, recipient_id, dedupe_key)` inside the event's `dedupeWindowMs`.
6. **Provider interfaces:** `EmailProvider.send({ to, subject, body, link })`, `SmsProvider.send({ to, body })`, `WhatsAppProvider.send({ to, template, params })`.

