import { pool } from "../db/db.js";

const DEFAULT_RULES = {
  minPhotos: 3,
  belowAvgThresholdPct: 45,
  bannedWords: ["scam", "wire first", "pay before viewing", "cash only before inspection", "cash direct", "outside app", "whatsapp"],
  autoApprovalPaused: false,
  rulesVersion: 1,
};

export async function getListingRules(client = pool) {
  try {
    const { rows } = await client.query(
      `SELECT current_value FROM platform_settings WHERE section = 'listing_rules'`
    );
    if (rows.length > 0 && rows[0].current_value) {
      return { ...DEFAULT_RULES, ...rows[0].current_value };
    }
  } catch {
    // fallback to defaults
  }
  return DEFAULT_RULES;
}

/**
 * Screens a property listing against platform_settings rules and records the outcome in listing_screenings.
 */
export async function screenPropertyListing(propertyId, dbClient = pool) {
  const rules = await getListingRules(dbClient);

  const { rows: propRows } = await dbClient.query(
    `SELECT p.*, u.id_verification_status AS landlord_ver_status
     FROM properties p
     JOIN users u ON u.id = p.landlord_id
     WHERE p.id = $1 AND p.deleted_at IS NULL`,
    [propertyId]
  );
  if (propRows.length === 0) {
    const err = new Error("Property not found");
    err.statusCode = 404;
    throw err;
  }
  const prop = propRows[0];
  const reasons = [];

  // 1. Global pause check
  if (rules.autoApprovalPaused) {
    reasons.push("Auto-approval is currently paused by platform admin");
  }

  // 2. Landlord must be ID verified
  if (String(prop.landlord_ver_status || "").toLowerCase() !== "verified") {
    reasons.push("Landlord ID is not verified");
  }

  // 3. Minimum photos (count both building gallery photos and unit interior photos)
  let imgs = [];
  if (Array.isArray(prop.images)) imgs = prop.images;
  else if (typeof prop.images === "string") {
    try {
      const parsed = JSON.parse(prop.images);
      if (Array.isArray(parsed)) imgs = parsed;
    } catch {
      imgs = prop.images ? [prop.images] : [];
    }
  }
  if (prop.cover_image && !imgs.includes(prop.cover_image)) {
    imgs = [prop.cover_image, ...imgs];
  }
  try {
    const { rows: unitImgRows } = await dbClient.query(
      `SELECT images FROM property_units WHERE property_id = $1`,
      [prop.id]
    );
    for (const row of unitImgRows) {
      if (Array.isArray(row.images)) {
        for (const uImg of row.images) {
          const url = typeof uImg === "string" ? uImg : uImg?.url;
          if (url && !imgs.includes(url)) imgs.push(url);
        }
      }
    }
  } catch {
    // ignore unit photo aggregation errors
  }
  if (imgs.length < Number(rules.minPhotos || 3)) {
    reasons.push(`Minimum ${rules.minPhotos} photos required (found ${imgs.length})`);
  }

  // 4. Banned words
  const haystack = `${prop.title || ""} ${prop.description || ""}`.toLowerCase();
  const hitWords = (rules.bannedWords || []).filter((w) => haystack.includes(String(w).toLowerCase()));
  if (hitWords.length > 0) {
    reasons.push(`Restricted wording detected: ${hitWords.join(", ")}`);
  }

  // 5. Duplicate address already listed by another landlord
  if (prop.address_line1 && prop.city) {
    const { rows: dupAddr } = await dbClient.query(
      `SELECT id FROM properties
       WHERE id <> $1 AND landlord_id <> $2 AND deleted_at IS NULL
         AND LOWER(COALESCE(address_line1, '')) = LOWER($3)
         AND LOWER(COALESCE(city, '')) = LOWER($4)
       LIMIT 1`,
      [prop.id, prop.landlord_id, prop.address_line1, prop.city]
    );
    if (dupAddr.length > 0) {
      reasons.push("Address already listed by another landlord");
    }
  }

  // 6. Reused photos: check BOTH cover_image URL match AND SHA-256 file_hashes across other landlords
  const { rows: imgRows } = await dbClient.query(
    `SELECT sha256 FROM property_images WHERE property_id = $1 AND sha256 IS NOT NULL
     UNION
     SELECT sha256 FROM file_hashes WHERE property_id = $1 AND sha256 IS NOT NULL`,
    [prop.id]
  );
  const propHashes = imgRows.map((r) => r.sha256).filter(Boolean);
  if (propHashes.length > 0) {
    const { rows: dupHash } = await dbClient.query(
      `SELECT id FROM file_hashes
       WHERE property_id <> $1 AND landlord_id <> $2 AND sha256 = ANY($3::text[])
       LIMIT 1`,
      [prop.id, prop.landlord_id, propHashes]
    );
    if (dupHash.length > 0) {
      reasons.push("Reused photo SHA-256 detected from another landlord listing");
    }
  }
  if (imgs.length > 0 && !reasons.some((r) => r.includes("Reused photo"))) {
    const { rows: dupPhoto } = await dbClient.query(
      `SELECT id FROM properties
       WHERE id <> $1 AND landlord_id <> $2 AND deleted_at IS NULL
         AND cover_image = ANY($3::text[])
       LIMIT 1`,
      [prop.id, prop.landlord_id, imgs]
    );
    if (dupPhoto.length > 0) {
      reasons.push("Reused photos detected from another landlord listing");
    }
  }

  // 7. Rent significantly below area median (requires >= 5 live listings in same city & type), OR impossibly low (< ₦20,000/yr)
  const rentKobo = Number(prop.rent_amount_kobo || Math.round(Number(prop.rent_amount || 0) * 100));
  if (rentKobo > 0 && rentKobo < 2000000) {
    reasons.push("Listing rent is suspiciously low and requires manual review");
  }
  if (rentKobo > 0 && prop.city) {
    const { rows: peers } = await dbClient.query(
      `SELECT COUNT(*)::int AS cnt,
              PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY rent_amount_kobo)::bigint AS median_kobo
       FROM properties
       WHERE id <> $1 AND deleted_at IS NULL
         AND LOWER(COALESCE(status, '')) IN ('approved', 'active', 'live')
         AND LOWER(COALESCE(city, '')) = LOWER($2)
         AND ($3::text IS NULL OR LOWER(COALESCE(property_type, '')) = LOWER($3))
         AND rent_amount_kobo > 0`,
      [prop.id, prop.city, prop.property_type || null]
    );
    const cnt = peers[0]?.cnt || 0;
    const medianKobo = Number(peers[0]?.median_kobo || 0);
    if (cnt >= 5 && medianKobo > 0) {
      const minAllowed = Math.round((medianKobo * (100 - Number(rules.belowAvgThresholdPct || 45))) / 100);
      if (rentKobo < minAllowed) {
        reasons.push(`Rent is more than ${rules.belowAvgThresholdPct}% below area median`);
      }
    }
  }

  // 8. Incomplete units check
  const { rows: units } = await dbClient.query(
    `SELECT id, annual_rent_kobo, rent_amount, payment_plan FROM property_units WHERE property_id = $1`,
    [prop.id]
  );
  const badUnit = units.find(
    (u) =>
      (Number(u.annual_rent_kobo || 0) <= 0 && Number(u.rent_amount || 0) <= 0) ||
      !["annual", "bi_annual", "bi-annual", "quarterly", "monthly"].includes(String(u.payment_plan || "").toLowerCase())
  );
  if (badUnit) {
    reasons.push("Incomplete unit pricing or missing payment plan");
  }

  const decision = reasons.length === 0 ? "approved" : "flagged";
  const score = Math.max(0, 100 - reasons.length * 20);
  const nextStatus = decision === "approved" ? "approved" : "in_review";
  const approvalType = decision === "approved" ? "auto" : "manual";

  await dbClient.query(
    `INSERT INTO listing_screenings (property_id, decision, reasons, rules_version, score)
     VALUES ($1, $2, $3, $4, $5)`,
    [prop.id, decision, JSON.stringify(reasons), Number(rules.rulesVersion || 1), score]
  );

  await dbClient.query(
    `UPDATE properties
     SET status = $1::text, approval_type = $2::text, verification_score = $3,
         risk_level = $4::text, approved_at = CASE WHEN $1::text = 'approved' THEN COALESCE(approved_at, NOW()) ELSE approved_at END
     WHERE id = $5`,
    [nextStatus, approvalType, score, decision === "approved" ? "low" : "high", prop.id]
  );

  return { decision, reasons, rules_version: Number(rules.rulesVersion || 1), score, status: nextStatus };
}

