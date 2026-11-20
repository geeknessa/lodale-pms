# Notifications Event Coverage

| Event Key | Triggering Action | File | Tested |
| :--- | :--- | :--- | :---: |
| `application_submitted` | Tenant submits application | `lodale-web/src/lib/mockApi/handlers/tenantLandlordHandlers.js` | Yes |
| `info_requested` / `application_info_requested` | Landlord/manager requests more info | `lodale-web/src/lib/mockApi/handlers/tenantLandlordHandlers.js` | Yes |
| `info_provided` / `application_info_updated` | Tenant responds to info request | `lodale-web/src/lib/mockApi/handlers/tenantLandlordHandlers.js` | Yes |
| `application_shortlisted` | Landlord/manager shortlists applicant | `lodale-web/src/lib/mockApi/handlers/tenantLandlordHandlers.js` | Yes |
| `recommendation_made` / `application_recommended` | Manager recommends applicant | `lodale-web/src/lib/mockApi/handlers/tenantLandlordHandlers.js` | Yes |
| `offer_sent` / `application_approved_offer` | Landlord approves & sends 72h offer | `lodale-web/src/lib/mockApi/handlers/tenantLandlordHandlers.js` | Yes |
| `offer_accepted` | Tenant accepts 72h offer | `lodale-web/src/lib/mockApi/handlers/tenantLandlordHandlers.js` | Yes |
| `offer_reminder_48h` / `offer_reminder_12h` / `offer_expired` | Scheduled demo-clock job | `lodale-web/src/lib/notifications/scheduler.js` | Yes |
| `viewing_requested` / `viewing_confirmed` / `viewing_declined` | Viewing slot proposed or confirmed | `lodale-web/src/lib/mockApi/handlers/tenantLandlordHandlers.js` | Yes |
| `viewing_reminder_24h` / `viewing_reminder_2h` | Scheduled demo-clock job | `lodale-web/src/lib/notifications/scheduler.js` | Yes |
| `guarantor_requested` / `guarantor_signed` / `guarantor_expired` | Guarantor invited, signed, or expired | `lodale-web/src/lib/mockApi/handlers/tenantLandlordHandlers.js` | Yes |
| `lease_sent` / `lease_changes_requested` / `lease_revised` | Lease drafted, change requested, revised | `lodale-web/src/lib/mockApi/handlers/tenantLandlordHandlers.js` | Yes |
| `lease_signed_by_tenant` / `lease_executed` | Tenant signs & landlord countersigns | `lodale-web/src/lib/mockApi/handlers/tenantLandlordHandlers.js` | Yes |
| `tenancy_started` | Handover completed or start date reached | `lodale-web/src/lib/mockApi/handlers/tenantLandlordHandlers.js` | Yes |
| `invoice_issued` / `move_in_invoice_issued` | Invoice created or lease executed | `lodale-web/src/lib/mockApi/handlers/tenantLandlordHandlers.js` | Yes |
| `invoice_due_7d` / `invoice_due_1d` / `invoice_due_today` / `invoice_overdue` | Scheduled demo-clock job | `lodale-web/src/lib/notifications/scheduler.js` | Yes |
| `move_in_payment_received` / `receipt_issued` | Payment recorded via `/rent/pay/:id` | `lodale-web/src/lib/mockApi/handlers/tenantLandlordHandlers.js` | Yes |
| `request_created` / `request_status_changed` / `request_resolved` | Maintenance ticket created or updated | `lodale-web/src/lib/mockApi/handlers/tenantLandlordHandlers.js` | Yes |
| `message_received` | Chat message sent (digest-batched; manager-tenant isolated from landlord) | `lodale-web/src/lib/mockApi/handlers/tenantLandlordHandlers.js` | Yes |
| `listing_submitted` / `listing_flagged_queue` / `listing_approved` / `listing_rejected` | Property submitted or reviewed by admin | `lodale-web/src/lib/mockApi/handlers/propertyHandlers.js`, `adminHandlers.js` | Yes |
| `saved_home_price_changed` / `property_archived` | Property rent updated or archived | `lodale-web/src/lib/mockApi/handlers/propertyHandlers.js` | Yes |
| `welcome` | User signs up or triggers test notification | `lodale-web/src/lib/mockApi/handlers/authHandlers.js`, `NotificationPreferencesPanel.jsx` | Yes |
| `id_document_approved` / `id_document_rejected` | Admin reviews verification document | `lodale-web/src/lib/mockApi/handlers/adminHandlers.js` | Yes |
| `account_suspended` / `account_reactivated` | Admin updates user status | `lodale-web/src/lib/mockApi/handlers/adminHandlers.js` | Yes |
| `review_received` | Rating/review submitted | `lodale-web/src/lib/mockApi/handlers/tenantLandlordHandlers.js` | Yes |
| `support_ticket_new` / `support_ticket_urgent` / `support_reply` | User or admin posts support message | `lodale-web/src/lib/mockApi/handlers/tenantLandlordHandlers.js` | Yes |

