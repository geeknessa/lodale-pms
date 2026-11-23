import { recomputeUserScore } from "./scoresService.js";

const SIGNED_TENANCY_STATUSES = new Set([
  "ready",
  "active",
  "ended",
  "terminated",
  "expired",
  "completed",
]);

const SIGNED_LEASE_STATUSES = new Set([
  "fully_signed",
  "executed",
  "active",
  "ready_for_move_in",
  "ended",
  "terminated",
  "expired",
]);

/**
 * Resolves safe landlord & assigned manager details for a tenancy/lease.
 * Contact details (phone, email) are unlocked only after the lease is fully signed.
 * Private fields such as NIN are never selected or returned.
 */
export async function getTenancyContacts(db, { tenancy = null, leases = [], landlordId = null, propertyId = null } = {}) {
  const effLandlordId = tenancy?.landlord_id || leases?.[0]?.landlord_id || landlordId;
  const effPropertyId = tenancy?.property_id || tenancy?.listing_id || leases?.[0]?.property_id || propertyId;

  if (!effLandlordId) {
    return { contactsUnlocked: false, landlord: null, manager: null };
  }

  const { rows: ldRows } = await db.query(
    `SELECT id, first_name, last_name, email,
            COALESCE(phone, phone_number) AS phone,
            id_verification_status
     FROM users
     WHERE id = $1 AND deleted_at IS NULL`,
    [effLandlordId]
  );
  const ld = ldRows[0];
  if (!ld) {
    return { contactsUnlocked: false, landlord: null, manager: null };
  }

  const score = await recomputeUserScore(db, effLandlordId, "landlord").catch(() => ({
    stars: 0,
    review_count: 0,
    display_label: "New · ID Verified",
  }));

  const tenancyStatus = String(tenancy?.status || "").toLowerCase();
  const leaseSigned = (leases || []).some((l) => {
    const ls = String(l?.status || "").toLowerCase();
    return Boolean((l?.tenant_signed_at && l?.landlord_signed_at) || SIGNED_LEASE_STATUSES.has(ls));
  });
  const contactsUnlocked = SIGNED_TENANCY_STATUSES.has(tenancyStatus) || leaseSigned;

  let manager = null;
  if (contactsUnlocked && effPropertyId) {
    const { rows: mgrRows } = await db.query(
      `SELECT u.id, u.first_name, u.last_name, u.email,
              COALESCE(u.phone, u.phone_number) AS phone
       FROM manager_access ma
       JOIN users u ON u.id = ma.manager_user_id
       WHERE ma.landlord_id = $1
         AND LOWER(ma.status::text) = 'active'
         AND ma.deleted_at IS NULL
         AND ma.removed_at IS NULL
         AND u.deleted_at IS NULL
         AND (ma.property_ids IS NULL OR cardinality(ma.property_ids) = 0 OR $2::uuid = ANY(ma.property_ids))
       ORDER BY ma.created_at ASC
       LIMIT 1`,
      [effLandlordId, effPropertyId]
    );
    if (mgrRows[0]) {
      const m = mgrRows[0];
      manager = {
        id: m.id,
        name: `${m.first_name || ""} ${m.last_name || ""}`.trim() || "Property Manager",
        phone: m.phone || null,
        email: m.email || null,
      };
    }
  }

  return {
    contactsUnlocked,
    landlord: {
      id: ld.id,
      name: `${ld.first_name || ""} ${ld.last_name || ""}`.trim() || "Landlord",
      verified: ld.id_verification_status === "verified",
      stars: Number(score.stars || 0),
      reviewCount: Number(score.review_count || 0),
      displayLabel: score.display_label || "New · ID Verified",
      phone: contactsUnlocked ? ld.phone || null : null,
      email: contactsUnlocked ? ld.email || null : null,
    },
    manager,
  };
}

