import { PropertyModel } from '../models/propertyModel.js';
import { UserModel } from '../models/userModel.js';
import { pool } from '../db/db.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { PropertyVerificationService } from '../services/propertyVerificationService.js';
import { screenPropertyListing } from '../services/screeningService.js';
import { dispatchNotification } from '../services/notificationDispatcher.js';
import { runSavedSearchAlerts } from '../worker.js';
import { autoApprovalService } from '../services/autoApprovalService.js';

const formatSafePrice = (rentAmount, period) => {
  const num = Number(rentAmount || 0);
  const p = String(period || '').toLowerCase();
  let suffix = '/yr';
  if (p === 'monthly' || (p.includes('month') && p !== '3_months')) suffix = '/mo';
  else if (p === 'quarterly' || p === '3_months') suffix = '/qtr';
  else if (p === 'bi_annual' || p === 'bi-annual') suffix = '/6 mos';
  else if (p === 'session') suffix = '/session';
  else if (p === 'semester') suffix = '/semester';
  return `₦${isNaN(num) ? '0' : num.toLocaleString()}${suffix}`;
};

const formatSafeLocation = (addr, city, state) => {
  const parts = [addr, city, state].filter(Boolean);
  if (parts.length > 0) return parts.join(', ');
  return 'Location not specified';
};

const cleanRuleOrAmenity = (val) => {
  if (typeof val !== 'string') return val;
  return val.replace(/^[{"]+|[}"]+$/g, '').trim();
};

export const normalizePropertyRecord = (p) => {
  const rawAmenities = Array.isArray(p.fetched_amenities) && p.fetched_amenities.length > 0 && p.fetched_amenities[0] !== null
    ? p.fetched_amenities
    : (Array.isArray(p.amenities) ? p.amenities : []);
  const amenities = rawAmenities.map(cleanRuleOrAmenity).filter(Boolean);

  const blocks = Array.isArray(p.fetched_blocks) && p.fetched_blocks.length > 0 && p.fetched_blocks[0] !== null
    ? p.fetched_blocks
    : (Array.isArray(p.blocks) ? p.blocks : []);

  const rawUnits = Array.isArray(p.fetched_units) && p.fetched_units.length > 0 && p.fetched_units[0] !== null
    ? p.fetched_units
    : (Array.isArray(p.units) ? p.units : []);

  const units = rawUnits
    .map((u) => {
      let uImages = [];
      if (Array.isArray(u.images)) {
        uImages = u.images.map((img) => (typeof img === 'object' ? img?.url : img)).filter(Boolean);
      } else if (typeof u.images === 'string' && u.images.trim()) {
        try {
          const parsedU = JSON.parse(u.images);
          if (Array.isArray(parsedU)) uImages = parsedU.filter(Boolean);
        } catch {
          uImages = [];
        }
      }
      const statusNorm = String(u.status || u.occupancy || 'vacant').toLowerCase();
      return {
        ...u,
        bedrooms: Number(u.bedrooms) || 1,
        bathrooms: Number(u.bathrooms) || 1,
        rent_amount: Number(u.rent_amount) || (u.annual_rent_kobo ? Number(u.annual_rent_kobo) / 100 : 0),
        rent_period: u.rent_period || u.payment_plan || 'annual',
        status: statusNorm,
        occupancy: statusNorm,
        images: uImages,
      };
    })
    .sort((a, b) => String(a.unit_name || '').localeCompare(String(b.unit_name || ''), undefined, { numeric: true }));

  let parsedImages = [];
  try {
    parsedImages = typeof p.images === 'string' ? JSON.parse(p.images) : (Array.isArray(p.images) ? p.images : []);
  } catch {
    parsedImages = [];
  }
  parsedImages = parsedImages.map((img) => (typeof img === 'object' ? img?.url : img)).filter(Boolean);

  const unitPhotos = [];
  for (const u of units) {
    for (const img of u.images || []) {
      if (img && !parsedImages.includes(img) && !unitPhotos.includes(img)) {
        unitPhotos.push(img);
      }
    }
  }
  const galleryImages = [...parsedImages, ...unitPhotos];
  const actualCoverImage =
    p.cover_image ||
    p.fetched_cover_image ||
    (galleryImages.length > 0 ? galleryImages[0] : null) ||
    '/src/assets/skyline_apartment.png';

  const unitBeds = units.map((u) => Number(u.bedrooms) || 0).filter((n) => n > 0);
  const unitBaths = units.map((u) => Number(u.bathrooms) || 0).filter((n) => n > 0);
  const unitRents = units.map((u) => Number(u.rent_amount) || 0).filter((n) => n > 0);

  const resolvedBedrooms = unitBeds.length > 0 ? Math.max(...unitBeds) : (Number(p.bedrooms) || 1);
  const resolvedBathrooms = unitBaths.length > 0 ? Math.max(...unitBaths) : (Number(p.bathrooms) || 1);
  const resolvedRentAmount = Number(p.rent_amount) > 0
    ? Number(p.rent_amount)
    : (unitRents.length > 0 ? Math.min(...unitRents) : 0);
  const resolvedRentPeriod = p.rent_period || units[0]?.rent_period || 'annual';

  const unitsCount = units.length > 0 ? units.length : (Number(p.units_count) || 1);
  const vacantUnitsCount = units.length > 0
    ? units.filter((u) => u.status === 'vacant').length
    : (p.is_occupied ? 0 : unitsCount);
  const occupiedUnitsCount = Math.max(0, unitsCount - vacantUnitsCount);

  const canonicalPropertyType = (p.property_type || (p.type ? String(p.type).toLowerCase() : 'single_house'))
    .toString()
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');

  let parsedHouseRules = [];
  if (Array.isArray(p.house_rules)) {
    parsedHouseRules = p.house_rules;
  } else if (typeof p.house_rules === 'string' && p.house_rules.trim()) {
    try {
      const parsed = JSON.parse(p.house_rules);
      if (Array.isArray(parsed)) parsedHouseRules = parsed;
      else parsedHouseRules = p.house_rules.split(',');
    } catch {
      parsedHouseRules = p.house_rules.split(',');
    }
  }
  if (parsedHouseRules.length === 0 && typeof p.rules === 'string' && p.rules.trim()) {
    parsedHouseRules = p.rules.split(',');
  }
  const houseRules = parsedHouseRules.map(cleanRuleOrAmenity).filter(Boolean);

  const rawMinIncome = p.minimum_income_required ?? p.minimumIncome;
  const minimumIncomeRequired =
    !rawMinIncome || String(rawMinIncome).trim() === '' || String(rawMinIncome).trim() === '0'
      ? 'No Minimum Income'
      : String(rawMinIncome).trim();
  const employmentRequirement =
    p.employment_requirement && String(p.employment_requirement).trim() !== ''
      ? String(p.employment_requirement).trim()
      : 'Any Employment';
  const requiresGuarantor = Boolean(p.requires_guarantor ?? p.requiresGuarantor ?? false);

  const rawDesc = typeof p.description === 'string' ? p.description.trim() : '';
  const description = rawDesc ? rawDesc.charAt(0).toUpperCase() + rawDesc.slice(1) : '';

  const ld = p.landlord_data?.id ? p.landlord_data : (p.landlord?.id ? p.landlord : null);
  const landlordFullName =
    p.landlord_name ||
    ld?.name ||
    (ld ? `${ld.first_name || ''} ${ld.last_name || ''}`.trim() : '') ||
    'Verified Landlord';
  const landlordVerified = ld?.id_verification_status
    ? String(ld.id_verification_status).toLowerCase() === 'verified'
    : true;

  const landlord = ld
    ? {
      ...ld,
      name: landlordFullName,
      verified: landlordVerified,
    }
    : null;

  return {
    ...p,
    type: canonicalPropertyType,
    property_type: canonicalPropertyType,
    address: p.address_line1 || p.address || '',
    address_line1: p.address_line1 || p.address || '',
    description,
    bedrooms: resolvedBedrooms,
    bathrooms: resolvedBathrooms,
    beds: resolvedBedrooms,
    baths: resolvedBathrooms,
    rent_amount: resolvedRentAmount,
    rent_period: resolvedRentPeriod,
    amenities,
    blocks,
    units,
    units_count: unitsCount,
    unitsCount,
    vacant_units_count: vacantUnitsCount,
    occupied_units_count: occupiedUnitsCount,
    is_occupied: unitsCount > 0 ? vacantUnitsCount === 0 : Boolean(p.is_occupied),
    images: parsedImages.length > 0 ? parsedImages : galleryImages,
    gallery_images: galleryImages.length > 0 ? galleryImages : [actualCoverImage],
    cover_image: actualCoverImage,
    house_rules: houseRules,
    rules: p.rules || houseRules.join(', '),
    minimum_income_required: minimumIncomeRequired,
    employment_requirement: employmentRequirement,
    requires_guarantor: requiresGuarantor,
    price: formatSafePrice(resolvedRentAmount, resolvedRentPeriod),
    location: formatSafeLocation(p.address_line1 || p.address, p.city, p.state),
    landlord_name: landlordFullName,
    landlord_verified: landlordVerified,
    landlord,
  };
};

const LIVE_PROPERTY_STATUSES = ['active_vacant', 'approved', 'live', 'active', 'occupied', 'active_occupied'];

const stripPrivatePropertyFields = (prop, req, hasRelationship = false) => {
  const sanitized = { ...prop };
  delete sanitized.ownership_doc;
  delete sanitized.ownership_doc_url;
  delete sanitized.ownership_doc_type;
  delete sanitized.verification_score;
  delete sanitized.risk_level;
  delete sanitized.verification_results;
  delete sanitized.auto_approve_at;
  delete sanitized.deletion_reason;
  Object.keys(sanitized).forEach(key => {
    if (key.startsWith('restoration_fee_')) {
      delete sanitized[key];
    }
  });

  const isOwnerOrAdmin = req?.user && (req.user.role === 'admin' || req.user.id === prop.landlord_id);
  const allowContact = isOwnerOrAdmin || hasRelationship;

  if (!allowContact) {
    if (sanitized.landlord && typeof sanitized.landlord === 'object') {
      const landlordCopy = { ...sanitized.landlord };
      delete landlordCopy.address;
      delete landlordCopy.phone;
      delete landlordCopy.phone_number;
      delete landlordCopy.email;
      sanitized.landlord = landlordCopy;
    }
    if (sanitized.landlord_data && typeof sanitized.landlord_data === 'object') {
      const landlordDataCopy = { ...sanitized.landlord_data };
      delete landlordDataCopy.address;
      delete landlordDataCopy.phone;
      delete landlordDataCopy.phone_number;
      delete landlordDataCopy.email;
      sanitized.landlord_data = landlordDataCopy;
    }
  }
  return sanitized;
};

export const propertyController = {
  getProperties: asyncHandler(async (req, res) => {
    const properties = await PropertyModel.getProperties(req.query);

    const formatted = properties.map(p => {
      const formattedProp = normalizePropertyRecord(p);
      const isOwnerOrAdmin = req.user && (req.user.role === 'admin' || req.user.id === p.landlord_id);
      return isOwnerOrAdmin ? formattedProp : stripPrivatePropertyFields(formattedProp, req);
    });

    res.json(formatted);
  }),

  getPropertiesByLandlord: asyncHandler(async (req, res) => {
    const { landlordId } = req.params;
    const effectiveScopeLandlordId = req.scope?.landlordId || req.user?.id;
    if (req.user && req.user.role !== 'admin' && String(effectiveScopeLandlordId) !== String(landlordId)) {
      return res.status(403).json({ error: 'Forbidden: You can only access your own properties' });
    }
    let properties = await PropertyModel.getPropertiesByLandlord(landlordId);
    if (req.user?.role === 'manager' && Array.isArray(req.scope?.allowedPropertyIds)) {
      const allowed = new Set(req.scope.allowedPropertyIds.map(String));
      properties = properties.filter((p) => allowed.has(String(p.id)));
    }

    const formatted = properties.map(p => ({
      ...normalizePropertyRecord(p),
      admin_notes: p.fetched_admin_notes,
    }));

    res.json(formatted);
  }),

  getPropertyById: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const property = await PropertyModel.findByIdOrSlug(id);

    if (!property) {
      return res.status(404).json({ error: 'Property not found' });
    }

    const isOwnerOrAdmin = req.user && (req.user.role === 'admin' || req.user.id === property.landlord_id);
    const isLive = LIVE_PROPERTY_STATUSES.includes(String(property.status || '').toLowerCase());
    const isDeleted = property.is_deleted === true || property.status === 'deleted';

    if (!isOwnerOrAdmin && (!isLive || isDeleted)) {
      return res.status(404).json({ error: 'Property not found' });
    }

    const formatted = normalizePropertyRecord(property);

    let hasRelationship = false;
    if (req.user && !isOwnerOrAdmin) {
      try {
        const relRes = await pool.query(
          `SELECT 1 FROM leases WHERE tenant_id = $1 AND property_id = $2
           UNION
           SELECT 1 FROM applications WHERE tenant_id = $1 AND property_id = $2
           LIMIT 1`,
          [req.user.id, property.id]
        );
        hasRelationship = relRes.rows.length > 0;
      } catch (e) {
        hasRelationship = false;
      }
    }

    res.json(isOwnerOrAdmin ? formatted : stripPrivatePropertyFields(formatted, req, hasRelationship));
  }),

  createProperty: asyncHandler(async (req, res) => {
    const {
      title, description, address_line1, address, city, state, rent_amount,
      bedrooms, bathrooms, property_type, amenities,
      ownership_doc, ownership_doc_url, ownership_doc_type, latitude, longitude,
      rules, images, photos, cover_image, blocks, units,
      is_occupied, tenant_name, tenant_contact, lease_start_date, available_from,
      minimum_income_required, minimumIncome, requiredIncomeRange,
      requires_guarantor, requiresGuarantor,
      employment_requirement, employmentRequirement,
      house_rules, houseRules
    } = req.body;

    const finalAddress = address_line1 || address || '';
    const finalImages = Array.isArray(images) && images.length > 0 ? images : (Array.isArray(photos) ? photos : []);
    const finalRentAmount = Number(rent_amount) > 0
      ? Number(rent_amount)
      : (Array.isArray(units) && units.length > 0 ? Number(units[0].rent_amount || 0) : 0);

    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now();
    let effectiveLandlordId = req.scope?.landlordId || (req.user ? req.user.id : null);
    if (req.user && req.user.role === 'admin' && req.body.landlord_id) {
      effectiveLandlordId = req.body.landlord_id;
    }
    if (!effectiveLandlordId) {
      return res.status(401).json({ error: 'Unauthorized: Landlord identity required' });
    }
    const sanitizedPropertyType = (property_type || 'single_house').toString().trim().toLowerCase().replace(/\s+/g, '_');

    const property = await PropertyModel.createProperty({
      effectiveLandlordId, title, slug, description, sanitizedPropertyType,
      address_line1: finalAddress, city, state, bedrooms, bathrooms, rent_amount: finalRentAmount,
      status: 'pending_review',
      ownership_doc, ownership_doc_url, ownership_doc_type, latitude, longitude,
      rules, images: finalImages, cover_image: cover_image || finalImages[0] || null, blocks, units,
      is_occupied, tenant_name, tenant_contact, lease_start_date, available_from,
      minimum_income_required: minimum_income_required || minimumIncome || requiredIncomeRange || null,
      requires_guarantor: requires_guarantor !== undefined ? Boolean(requires_guarantor) : Boolean(requiresGuarantor),
      employment_requirement: employment_requirement || employmentRequirement || null,
      house_rules: house_rules ?? houseRules ?? null,
    });

    if (Array.isArray(amenities) && amenities.length > 0) {
      for (const amenity of amenities) {
        await PropertyModel.addAmenity(property.id, amenity);
      }
    }

    // Run unified screening engine (also persists listing_screenings & updates property status)
    const screening = await screenPropertyListing(property.id, pool);
    const qualifiesForAutoApproval = screening.decision === 'approved';
    const assignedStatus = screening.status; // 'approved' or 'in_review'
    const approvalType = qualifiesForAutoApproval ? 'automatic' : 'pending';
    const approvedAt = qualifiesForAutoApproval ? new Date().toISOString() : null;

    const queueStatus = qualifiesForAutoApproval ? 'approved' : 'queued';
    await PropertyModel.queueForApproval(property.id, effectiveLandlordId, queueStatus);

    const createdBlocks = await PropertyModel.getBlocks(property.id);
    const createdUnits = await PropertyModel.getUnits(property.id);

    const responseMessage = qualifiesForAutoApproval
      ? 'Property passed automated screening! It is now live.'
      : 'Property submitted! It has been flagged for admin review before going live.';

    // Notify landlord & admins (with action indicator if flagged)
    try {
      await dispatchNotification({
        userId: effectiveLandlordId,
        landlordId: effectiveLandlordId,
        type: 'listing_submitted',
        eventType: 'listing_submitted',
        kind: 'update',
        category: 'listings',
        title: qualifiesForAutoApproval ? 'Listing is now live' : 'Listing submitted for review',
        body: qualifiesForAutoApproval
          ? `"${title || 'New property'}" passed screening and is now live.`
          : `"${title || 'New property'}" is pending admin review.`,
        link: '/dashboard/landlord/properties',
        entityType: 'property',
        entityId: property.id,
      });

      if (!qualifiesForAutoApproval) {
        const admins = await pool.query("SELECT id FROM users WHERE primary_role = 'admin' AND deleted_at IS NULL");
        for (const admin of admins.rows) {
          await dispatchNotification({
            userId: admin.id,
            type: 'listing_flagged',
            eventType: 'listing_flagged',
            kind: 'action',
            category: 'listings',
            title: 'Flagged listing awaiting review',
            body: `"${title || 'Untitled'}" was flagged: ${screening.reasons.join('; ')}`,
            link: '/admin/listings',
            entityType: 'property',
            entityId: property.id,
          });
        }
      } else {
        runSavedSearchAlerts().catch(() => { });
      }
    } catch (_e) { }

    res.status(201).json({
      ...property,
      blocks: createdBlocks,
      units: createdUnits,
      status: assignedStatus,
      approval_type: approvalType,
      verification_score: screening.score,
      risk_level: qualifiesForAutoApproval ? 'low' : 'high',
      approved_at: approvedAt,
      review_reasons: screening.reasons,
      message: responseMessage
    });
  }),

  updateProperty: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const existingProperty = await PropertyModel.findByIdOrSlug(id);
    if (!existingProperty) {
      return res.status(404).json({ error: 'Property not found' });
    }
    const effectiveOwnerId = req.scope?.landlordId || req.user.id;
    if (String(existingProperty.landlord_id) !== String(effectiveOwnerId) && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: You can only update your own properties' });
    }

    const data = req.body;
    delete data.status;

    // Quick sanitization of price from rent string to number if needed, but only if rent_amount isn't explicitly provided
    if (data.price && (data.rent_amount === undefined || data.rent_amount === null || data.rent_amount === "")) {
      const firstPart = String(data.price).split('-')[0].replace(/[^0-9.]/g, "");
      data.rent_amount = parseFloat(firstPart) || 0;
    }

    const updated = await PropertyModel.updateProperty(id, data);
    if (!updated) {
      return res.status(404).json({ error: 'Property not found' });
    }

    const updatedFull = await PropertyModel.findByIdOrSlug(updated.id);
    res.json(normalizePropertyRecord(updatedFull || updated));
  }),

  deleteProperty: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const existingProperty = await PropertyModel.findByIdOrSlug(id);
    if (!existingProperty) {
      return res.status(404).json({ error: 'Property not found' });
    }
    if (existingProperty.landlord_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: You can only delete your own properties' });
    }

    autoApprovalService.cancelScheduledAutoApproval(id);
    await PropertyModel.deleteProperty(id);
    res.json({ message: 'Property deleted successfully' });
  }),

  updatePropertyStatus: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({ error: 'Status is required' });
    }

    const existingProperty = await PropertyModel.findByIdOrSlug(id);
    if (!existingProperty) {
      return res.status(404).json({ error: 'Property not found' });
    }
    if (existingProperty.landlord_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: You can only update status of your own properties' });
    }

    const normalizedStatus = String(status).trim().toLowerCase();
    const LIVE_STATUSES = ['active_vacant', 'approved', 'live', 'active'];
    const ALLOWED_LANDLORD_STATUSES = ['inactive', 'occupied', 'active_occupied'];

    if (req.user.role !== 'admin') {
      if (LIVE_STATUSES.includes(normalizedStatus)) {
        return res.status(403).json({ error: 'Forbidden: Landlords cannot approve listings or set them to live/approved status' });
      }
      if (!ALLOWED_LANDLORD_STATUSES.includes(normalizedStatus)) {
        return res.status(400).json({ error: `Forbidden: Landlords can only set status to: ${ALLOWED_LANDLORD_STATUSES.join(', ')}` });
      }
    }

    autoApprovalService.cancelScheduledAutoApproval(id);
    const updated = await PropertyModel.updatePropertyStatus(id, normalizedStatus);
    if (!updated) {
      return res.status(404).json({ error: 'Property not found' });
    }

    if (normalizedStatus === 'rejected') {
      try {
        await pool.query(
          "UPDATE listing_approval_queue SET queue_status = 'rejected', reviewed_at = NOW() WHERE property_id = $1",
          [updated.id]
        );
      } catch (_e) {
        // Safe fallback if listing_approval_queue table row is not present
      }
    }

    res.json({ message: `Property status updated to ${normalizedStatus}`, property: updated });
  }),

  requestPropertyDeletion: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { reason } = req.body;

    if (!reason) {
      return res.status(400).json({ error: 'Deletion reason is required' });
    }

    const existingProperty = await PropertyModel.findByIdOrSlug(id);
    if (!existingProperty) {
      return res.status(404).json({ error: 'Property not found' });
    }
    if (existingProperty.landlord_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: You can only request deletion of your own properties' });
    }

    const updated = await PropertyModel.requestDeletion(id, reason);
    if (!updated) {
      return res.status(400).json({ error: 'Property not found or is currently occupied.' });
    }

    try {
      const admins = await pool.query("SELECT id FROM users WHERE primary_role = 'admin' OR LOWER(email) = 'admin'");
      for (const admin of admins.rows) {
        await pool.query(
          `INSERT INTO notifications (user_id, title, message, type)
           VALUES ($1, $2, $3, $4)`,
          [admin.id, 'Property Deletion Requested', `Landlord requested deletion for "${existingProperty.title || 'property'}". Reason: ${reason}`, 'warning']
        );
      }
    } catch (_e) { }

    res.json({ message: 'Property deletion requested. Pending admin approval.', property: updated });
  }),

  requestPropertySuspension: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { reason } = req.body;

    if (!reason) {
      return res.status(400).json({ error: 'Suspension reason is required' });
    }

    const existingProperty = await PropertyModel.findByIdOrSlug(id);
    if (!existingProperty) {
      return res.status(404).json({ error: 'Property not found' });
    }
    if (existingProperty.landlord_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: You can only request suspension of your own properties' });
    }

    const updated = await PropertyModel.requestSuspension(id, reason);
    if (!updated) {
      return res.status(400).json({ error: 'Property not found or is currently occupied.' });
    }

    try {
      const admins = await pool.query("SELECT id FROM users WHERE primary_role = 'admin' OR LOWER(email) = 'admin'");
      for (const admin of admins.rows) {
        await pool.query(
          `INSERT INTO notifications (user_id, title, message, type)
           VALUES ($1, $2, $3, $4)`,
          [admin.id, 'Property Suspension Requested', `Landlord requested suspension for "${existingProperty.title || 'property'}". Reason: ${reason}`, 'warning']
        );
      }
    } catch (_e) { }

    res.json({ message: 'Property suspension requested. Pending admin approval.', property: updated });
  }),

  approvePropertyDeletion: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const existing = await PropertyModel.findByIdOrSlug(id);
    const result = await PropertyModel.approveDeletion(id);
    if (existing?.landlord_id) {
      try {
        await pool.query(
          `INSERT INTO notifications (user_id, title, message, type)
           VALUES ($1, $2, $3, $4)`,
          [existing.landlord_id, 'Property Deletion Approved', `Your request to delete "${existing.title || 'listing'}" has been approved.`, 'info']
        );
      } catch (_e) { }
    }
    res.json({ message: 'Property deletion approved and removed successfully.', result });
  }),

  rejectPropertyDeletion: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const updated = await PropertyModel.rejectDeletion(id);
    if (updated?.landlord_id) {
      try {
        await pool.query(
          `INSERT INTO notifications (user_id, title, message, type)
           VALUES ($1, $2, $3, $4)`,
          [updated.landlord_id, 'Property Deletion Request Rejected', `Your request to delete "${updated.title || 'listing'}" was rejected by admin.`, 'warning']
        );
      } catch (_e) { }
    }
    res.json({ message: 'Property deletion request rejected.', property: updated });
  }),

  approvePropertySuspension: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const updated = await PropertyModel.approveSuspension(id);
    if (updated?.landlord_id) {
      try {
        await pool.query(
          `INSERT INTO notifications (user_id, title, message, type)
           VALUES ($1, $2, $3, $4)`,
          [updated.landlord_id, 'Property Suspension Approved', `Your request to suspend "${updated.title || 'listing'}" has been approved.`, 'info']
        );
      } catch (_e) { }
    }
    res.json({ message: 'Property suspension approved.', property: updated });
  }),

  rejectPropertySuspension: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const updated = await PropertyModel.rejectSuspension(id);
    if (updated?.landlord_id) {
      try {
        await pool.query(
          `INSERT INTO notifications (user_id, title, message, type)
           VALUES ($1, $2, $3, $4)`,
          [updated.landlord_id, 'Property Suspension Request Rejected', `Your request to suspend "${updated.title || 'listing'}" was rejected by admin.`, 'warning']
        );
      } catch (_e) { }
    }
    res.json({ message: 'Property suspension request rejected.', property: updated });
  }),

  getPendingRequests: asyncHandler(async (req, res) => {
    const requests = await PropertyModel.getPendingRequests();
    res.json({ requests });
  }),

  // ---- SAVED PROPERTIES ----
  getSavedProperties: asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const properties = await PropertyModel.getSavedProperties(userId);

    const formatted = await Promise.all(properties.map(async (p) => {
      const full = await PropertyModel.findByIdOrSlug(p.id);
      const norm = normalizePropertyRecord(full || p);
      return stripPrivatePropertyFields(norm, req);
    }));

    res.json(formatted);
  }),

  saveProperty: asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { id: propertyId } = req.params;

    await PropertyModel.saveProperty(userId, propertyId);
    res.json({ success: true, message: 'Property saved' });
  }),

  unsaveProperty: asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { id: propertyId } = req.params;

    await PropertyModel.unsaveProperty(userId, propertyId);
    res.json({ success: true, message: 'Property removed from saved' });
  })
};
