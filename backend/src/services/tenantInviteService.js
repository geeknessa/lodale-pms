import crypto from "node:crypto";
import { createDraftLeaseWithVersion } from "./leaseService.js";
import { dispatchNotification } from "./notificationDispatcher.js";

function computeEndDate(startDateStr, termMonths = 12) {
  const d = startDateStr ? new Date(startDateStr) : new Date();
  if (Number.isNaN(d.getTime())) {
    const fallback = new Date();
    fallback.setMonth(fallback.getMonth() + Number(termMonths || 12));
    return fallback.toISOString().slice(0, 10);
  }
  const end = new Date(d);
  end.setMonth(end.getMonth() + Number(termMonths || 12));
  return end.toISOString().slice(0, 10);
}

/**
 * Attaches an invited tenant to the invited property/unit, creates a pending
 * tenancy + sent lease in Documents, and notifies the landlord.
 */
export async function acceptTenantInvitation(tx, { invite, tenantUser }) {
  if (!invite || invite.role !== "tenant") return null;

  const meta = invite.metadata || {};
  const landlordId = meta.landlordId || invite.inviter_id;
  const propertyId = invite.property_id;
  const unitId = invite.unit_id || null;
  const startDate = meta.leaseStartDate || new Date().toISOString().slice(0, 10);
  const termMonths = Number(meta.leaseTermMonths || 12);
  const endDate = computeEndDate(startDate, termMonths);

  let tenancy = null;
  let lease = null;

  if (propertyId && tenantUser?.id) {
    // Prevent duplicate attachment if already accepted
    const { rows: existingTen } = await tx.query(
      `SELECT id FROM tenancies
       WHERE property_id = $1 AND ($2::uuid IS NULL OR unit_id = $2)
         AND tenant_id = $3 AND LOWER(COALESCE(status,'')) IN ('pending','ready','active')
       LIMIT 1`,
      [propertyId, unitId, tenantUser.id]
    );

    if (existingTen.length === 0) {
      const { rows: appRows } = await tx.query(
        `INSERT INTO property_applications (
           id, property_id, listing_id, unit_id, landlord_id, tenant_id,
           status, notes, form, submitted_at, updated_at
         )
         VALUES (gen_random_uuid(), $1, $1, $2, $3, $4, 'lease_in_progress', $5, $6::jsonb, NOW(), NOW())
         RETURNING *`,
        [
          propertyId,
          unitId,
          landlordId,
          tenantUser.id,
          meta.note || "Invited by landlord",
          JSON.stringify({ desiredMoveInDate: startDate, leaseTermMonths: termMonths, source: "invite" }),
        ]
      );
      const application = appRows[0];

      const created = await createDraftLeaseWithVersion(tx, {
        application,
        propertyId,
        unitId,
        landlordId,
        tenantId: tenantUser.id,
        createdBy: landlordId,
      });
      lease = created.lease;

      const { rows: tenRows } = await tx.query(
        `INSERT INTO tenancies (
           id, property_id, unit_id, listing_id, application_id, landlord_id, tenant_id,
           source, status, claim_status, start_date, end_date, payment_plan,
           annual_rent_kobo, service_charge_kobo, caution_deposit_kobo, updated_at
         )
         VALUES (
           gen_random_uuid(), $1, $2, $1, $3, $4, $5,
           'invite', 'pending', 'claimed', $6, $7, $8,
           $9, $10, $11, NOW()
         )
         RETURNING *`,
        [
          propertyId,
          lease?.unit_id || unitId,
          application.id,
          landlordId,
          tenantUser.id,
          startDate,
          endDate,
          lease?.payment_plan || "annual",
          Number(lease?.annual_rent_kobo || lease?.rent_kobo || 0),
          Number(lease?.service_charge_kobo || 0),
          Number(lease?.caution_deposit_kobo || 0),
        ]
      );
      tenancy = tenRows[0];

      if (lease?.id) {
        const { rows: updatedLease } = await tx.query(
          `UPDATE leases
           SET tenancy_id = $1, start_date = $2, end_date = $3,
               status = CASE WHEN LOWER(status) = 'draft' THEN 'sent' ELSE status END,
               updated_at = NOW()
           WHERE id = $4
           RETURNING *`,
          [tenancy.id, startDate, endDate, lease.id]
        );
        lease = updatedLease[0] || lease;
      }
    }
  }

  const tenantName =
    `${tenantUser?.first_name || ""} ${tenantUser?.last_name || ""}`.trim() ||
    invite.invited_name ||
    invite.email;

  await dispatchNotification(
    {
      userId: landlordId,
      landlordId,
      type: "invite_accepted",
      eventType: "invite_accepted",
      kind: "update",
      category: "applications",
      title: "Tenant invitation accepted",
      body: `${tenantName} accepted your tenancy invitation${meta.propertyTitle ? ` for ${meta.propertyTitle}` : ""}.`,
      link: "/dashboard/landlord/tenants",
      entityType: "tenant_invite",
      entityId: invite.id,
    },
    tx
  );

  return { tenancy, lease };
}

export function hashInviteToken(raw) {
  return crypto.createHash("sha256").update(String(raw)).digest("hex");
}

