import { pool } from '../db/db.js';

export const PropertyModel = {
  async getProperties(queryParams) {
    const { city, search, propertyType } = queryParams;

    let query = `
      SELECT p.*, 
        (SELECT COUNT(*) FROM property_units u WHERE u.property_id = p.id) as units_count,
        COALESCE((SELECT json_agg(a.amenity) FROM property_amenities a WHERE a.property_id = p.id), '[]'::json) as fetched_amenities,
        (SELECT storage_url FROM property_images pi WHERE pi.property_id = p.id AND pi.is_cover = TRUE LIMIT 1) as fetched_cover_image,
        (SELECT json_build_object('id', u.id, 'first_name', u.first_name, 'last_name', u.last_name, 'avatar_url', u.avatar_url, 'address', lp.address, 'location', lp.location, 'phone', u.phone_number, 'email', u.email) FROM users u LEFT JOIN landlord_profiles lp ON lp.user_id = u.id WHERE u.id = p.landlord_id) as landlord_data
      FROM properties p 
      WHERE (p.is_deleted IS FALSE OR p.is_deleted IS NULL) 
        AND p.status::text IN ('active_vacant', 'approved', 'live', 'active', 'occupied', 'active_occupied')`;
    const params = [];

    if (city) {
      params.push(`%${city.toLowerCase()}%`);
      query += ` AND LOWER(p.city) LIKE $${params.length}`;
    }

    if (propertyType) {
      params.push(propertyType);
      query += ` AND p.property_type::text = $${params.length}`;
    }

    if (search) {
      const term = `%${search.toLowerCase()}%`;
      params.push(term);
      const idx = params.length;
      query += ` AND (LOWER(p.title) LIKE $${idx} OR LOWER(p.address_line1) LIKE $${idx} OR LOWER(p.city) LIKE $${idx})`;
    }

    query += ' ORDER BY p.created_at DESC';

    const propRes = await pool.query(query, params);
    return propRes.rows;
  },

  async getPropertiesByLandlord(landlordId) {
    const res = await pool.query(
      `SELECT p.*, 
        COALESCE((SELECT json_agg(a.amenity) FROM property_amenities a WHERE a.property_id = p.id), '[]'::json) as fetched_amenities,
        COALESCE((SELECT json_agg(b.*) FROM property_blocks b WHERE b.property_id = p.id), '[]'::json) as fetched_blocks,
        COALESCE((SELECT json_agg(u.*) FROM property_units u WHERE u.property_id = p.id), '[]'::json) as fetched_units,
        (SELECT rejection_reason FROM listing_approval_queue WHERE property_id = p.id ORDER BY submitted_at DESC LIMIT 1) as fetched_admin_notes,
        (SELECT json_build_object('id', u.id, 'first_name', u.first_name, 'last_name', u.last_name, 'avatar_url', u.avatar_url, 'address', lp.address, 'location', lp.location, 'phone', u.phone_number, 'email', u.email) FROM users u LEFT JOIN landlord_profiles lp ON lp.user_id = u.id WHERE u.id = p.landlord_id) as landlord_data
       FROM properties p 
       WHERE p.landlord_id::text = $1 AND (p.is_deleted IS FALSE OR p.is_deleted IS NULL) 
       ORDER BY p.created_at DESC`,
      [landlordId]
    );
    return res.rows;
  },

  async findByIdOrSlug(idOrSlug) {
    const res = await pool.query(
      `SELECT p.*, 
        COALESCE((SELECT json_agg(a.amenity) FROM property_amenities a WHERE a.property_id = p.id), '[]'::json) as fetched_amenities,
        COALESCE((SELECT json_agg(b.*) FROM property_blocks b WHERE b.property_id = p.id), '[]'::json) as fetched_blocks,
        COALESCE((SELECT json_agg(u.*) FROM property_units u WHERE u.property_id = p.id), '[]'::json) as fetched_units,
        (SELECT storage_url FROM property_images pi WHERE pi.property_id = p.id AND pi.is_cover = TRUE LIMIT 1) as fetched_cover_image,
        (SELECT json_build_object('id', u.id, 'first_name', u.first_name, 'last_name', u.last_name, 'avatar_url', u.avatar_url, 'address', lp.address, 'location', lp.location, 'phone', u.phone_number, 'email', u.email) FROM users u LEFT JOIN landlord_profiles lp ON lp.user_id = u.id WHERE u.id = p.landlord_id) as landlord_data
       FROM properties p 
       WHERE p.id::text = $1 OR p.slug = $1`,
      [idOrSlug]
    );
    return res.rows[0] || null;
  },

  async getAmenities(propertyId) {
    const res = await pool.query('SELECT amenity FROM property_amenities WHERE property_id = $1', [propertyId]);
    return res.rows.map(a => a.amenity);
  },

  async getCoverImage(propertyId) {
    // Only querying property_images if it exists, otherwise returning default in controller
    try {
      const res = await pool.query('SELECT storage_url FROM property_images WHERE property_id = $1 AND is_cover = TRUE LIMIT 1', [propertyId]);
      return res.rows[0]?.storage_url || null;
    } catch (e) {
      // Table might not exist yet
      return null;
    }
  },

  async createProperty(data) {
    const {
      effectiveLandlordId, title, slug, description, sanitizedPropertyType,
      address_line1, city, state, bedrooms, bathrooms, rent_amount, status,
      ownership_doc, ownership_doc_url, ownership_doc_type, latitude, longitude,
      rules, images, cover_image, blocks = [], units = [],
      is_occupied, tenant_name, tenant_contact, lease_start_date, available_from,
      minimum_income_required, requires_guarantor,
      employment_requirement = null, house_rules = null,
      verification_score = null, approval_type = null, risk_level = null,
      verification_results = null, approved_at = null, auto_approve_at = null
    } = data;

    const safeLeaseStart = (lease_start_date && typeof lease_start_date === 'string' && lease_start_date.trim() !== "") ? lease_start_date : null;
    const safeAvailableFrom = (available_from && typeof available_from === 'string' && available_from.trim() !== "") ? available_from : null;

    const parseInteger = (val, defaultVal = 1) => {
      if (typeof val === 'number' && !isNaN(val)) return Math.floor(val);
      if (!val) return defaultVal;
      const match = String(val).match(/\d+/);
      return match ? parseInt(match[0], 10) : defaultVal;
    };

    const finalBedrooms = parseInteger(bedrooms, 1);
    const finalBathrooms = parseInteger(bathrooms, 1);
    const finalPropertyType = (sanitizedPropertyType || data.property_type || 'single_house').toString().trim().toLowerCase().replace(/\s+/g, '_');

    const rentNum = Number(rent_amount) || 0;
    const rentKobo = data.rent_amount_kobo !== undefined ? Number(data.rent_amount_kobo) : Math.round(rentNum * 100);

    const finalMinIncome =
      minimum_income_required && String(minimum_income_required).trim() !== '' && String(minimum_income_required).trim() !== '0'
        ? String(minimum_income_required).trim()
        : null;
    const finalEmpReq =
      employment_requirement && String(employment_requirement).trim() !== ''
        ? String(employment_requirement).trim()
        : null;
    const finalHouseRules = Array.isArray(house_rules)
      ? JSON.stringify(house_rules)
      : (typeof house_rules === 'string' && house_rules.trim() !== '' ? house_rules : null);

    const insertRes = await pool.query(`
      INSERT INTO properties (
        landlord_id, title, slug, description, property_type, address_line1, city, state, 
        bedrooms, bathrooms, rent_amount, rent_amount_kobo, status, ownership_doc, ownership_doc_url, 
        ownership_doc_type, latitude, longitude, rules, images, cover_image,
        is_occupied, tenant_name, tenant_contact, lease_start_date, available_from,
        minimum_income_required, requires_guarantor, employment_requirement, house_rules,
        verification_score, approval_type, risk_level, verification_results, approved_at,
        auto_approve_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $36, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $34, $35, $29, $30, $31, $32, $33)
      RETURNING *
    `, [
      effectiveLandlordId, title, slug, description || '',
      finalPropertyType, address_line1, city || 'Abuja', state || 'Abuja',
      finalBedrooms, finalBathrooms, rentNum, status || 'pending_review',
      ownership_doc || null, ownership_doc_url || null, ownership_doc_type || null,
      latitude ? Number(latitude) : null, longitude ? Number(longitude) : null,
      rules || null,
      images ? (typeof images === 'string' ? images : JSON.stringify(images)) : '[]', cover_image || null,
      is_occupied || false, tenant_name || null, tenant_contact || null, safeLeaseStart, safeAvailableFrom,
      finalMinIncome, Boolean(requires_guarantor),
      verification_score, approval_type, risk_level,
      typeof verification_results === 'object' && verification_results !== null ? JSON.stringify(verification_results) : verification_results,
      approved_at,
      auto_approve_at,
      finalEmpReq,
      finalHouseRules,
      rentKobo
    ]);
    const property = insertRes.rows[0];

    // Map of block name -> block UUID
    const blockIdMap = {};

    if (Array.isArray(blocks) && blocks.length > 0) {
      for (const b of blocks) {
        if (!b.name || !b.name.trim()) continue;
        const bRes = await pool.query(`
          INSERT INTO property_blocks (property_id, name, description)
          VALUES ($1, $2, $3)
          RETURNING *
        `, [property.id, b.name.trim(), b.description || '']);
        blockIdMap[b.name.trim()] = bRes.rows[0].id;
      }
    }

    if (Array.isArray(units) && units.length > 0) {
      for (const u of units) {
        if (!u.unit_name || !u.unit_name.trim()) continue;
        const bId = u.block_name && blockIdMap[u.block_name.trim()] ? blockIdMap[u.block_name.trim()] : null;
        const unitImgs = Array.isArray(u.images) ? u.images : (Array.isArray(u.photos) ? u.photos : []);
        const unitRent = Number(u.rent_amount) || Number(rent_amount) || 0;
        const annualRentKobo = u.annual_rent_kobo !== undefined ? Number(u.annual_rent_kobo) : Math.round(unitRent * 100);
        const serviceChargeKobo = u.service_charge_kobo !== undefined ? Number(u.service_charge_kobo) : Math.round(Number(u.service_charge || 0) * 100);
        const cautionDepositKobo = u.caution_deposit_kobo !== undefined ? Number(u.caution_deposit_kobo) : Math.round(Number(u.caution_deposit || 0) * 100);
        const rawPlan = String(u.payment_plan || u.rent_period || 'annual').toLowerCase();
        const paymentPlan = rawPlan === 'bi-annual' ? 'bi_annual' : rawPlan === 'annually' ? 'annual' : rawPlan;
        await pool.query(`
          INSERT INTO property_units (
            property_id, block_id, unit_name, bedrooms, bathrooms, rent_amount, rent_period,
            annual_rent_kobo, service_charge_kobo, caution_deposit_kobo, payment_plan,
            status, description, amenities, rules, images
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
        `, [
          property.id,
          bId,
          u.unit_name.trim(),
          parseInteger(u.bedrooms, finalBedrooms),
          parseInteger(u.bathrooms, finalBathrooms),
          unitRent,
          u.rent_period || paymentPlan,
          annualRentKobo,
          serviceChargeKobo,
          cautionDepositKobo,
          paymentPlan,
          u.status || 'vacant',
          u.description || '',
          u.amenities || '',
          u.rules || '',
          unitImgs
        ]);
      }
    } else {
      const unitRent = Number(rent_amount) || 0;
      await pool.query(`
        INSERT INTO property_units (property_id, unit_name, bedrooms, bathrooms, rent_amount, rent_period, annual_rent_kobo, payment_plan, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      `, [
        property.id,
        'Main Unit',
        finalBedrooms,
        finalBathrooms,
        unitRent,
        'annual',
        Math.round(unitRent * 100),
        'annual',
        'vacant'
      ]);
    }

    return property;
  },

  async getBlocks(propertyId) {
    try {
      const res = await pool.query('SELECT * FROM property_blocks WHERE property_id = $1 ORDER BY created_at ASC', [propertyId]);
      return res.rows;
    } catch (e) {
      return [];
    }
  },

  async getUnits(propertyId) {
    try {
      const res = await pool.query(`
        SELECT u.*, b.name as block_name 
        FROM property_units u 
        LEFT JOIN property_blocks b ON u.block_id = b.id 
        WHERE u.property_id = $1 
        ORDER BY u.unit_name ASC
      `, [propertyId]);
      return res.rows;
    } catch (e) {
      console.error("[PropertyModel.getUnits]", e.message);
      return [];
    }
  },

  async addAmenity(propertyId, amenity) {
    await pool.query('INSERT INTO property_amenities (property_id, amenity) VALUES ($1, $2)', [propertyId, amenity]);
  },

  async queueForApproval(propertyId, landlordId, queueStatus = 'queued') {
    try {
      const reviewedAt = queueStatus === 'approved' ? new Date().toISOString() : null;
      await pool.query(`
        INSERT INTO listing_approval_queue (property_id, submitted_by, queue_status, reviewed_at)
        VALUES ($1, $2, $3, $4)
      `, [propertyId, landlordId, queueStatus, reviewedAt]);
    } catch (e) {
      console.warn('listing_approval_queue table might not exist yet.');
    }
  },

  async getRejectionReason(propertyId) {
    try {
      const res = await pool.query('SELECT rejection_reason FROM listing_approval_queue WHERE property_id = $1 ORDER BY submitted_at DESC LIMIT 1', [propertyId]);
      return res.rows[0]?.rejection_reason || null;
    } catch (e) {
      return null;
    }
  },

  async updateProperty(id, data) {
    const {
      title, description, rent_amount, price, beds, bedrooms, baths, bathrooms,
      address_line1, city, state, property_type, cover_image, rules, images, amenities,
      is_occupied, tenant_name, tenant_contact, lease_start_date, available_from,
      minimum_income_required, minimumIncome,
      employment_requirement, employmentRequirement,
      requires_guarantor, requiresGuarantor,
      house_rules
    } = data;

    const parseNumeric = (val) => {
      if (val === undefined || val === null || val === "") return null;
      if (typeof val === 'number') return isNaN(val) ? null : val;
      const str = String(val).trim();
      const cleaned = str.split('-')[0].replace(/[^0-9.]/g, "");
      const parsed = parseFloat(cleaned);
      return isNaN(parsed) ? null : parsed;
    };

    // Convert undefined to null for COALESCE to work properly
    // Convert formatted price / rent strings safely without throwing NaN
    const rawRent = rent_amount !== undefined ? rent_amount : price;
    const safeRent = parseNumeric(rawRent);
    const safeBeds = parseNumeric(beds !== undefined ? beds : bedrooms);
    const safeBaths = parseNumeric(baths !== undefined ? baths : bathrooms);

    const safeLeaseStart = (lease_start_date && typeof lease_start_date === 'string' && lease_start_date.trim() !== "") ? lease_start_date : null;
    const safeAvailableFrom = (available_from && typeof available_from === 'string' && available_from.trim() !== "") ? available_from : null;

    const finalMinIncome = minimum_income_required || minimumIncome || null;
    const finalEmpReq = employment_requirement || employmentRequirement || null;
    const finalReqGuarantor = requires_guarantor !== undefined ? requires_guarantor : (requiresGuarantor !== undefined ? requiresGuarantor : null);

    let finalHouseRules = null;
    if (Array.isArray(house_rules)) {
      finalHouseRules = JSON.stringify(house_rules);
    } else if (typeof house_rules === 'string') {
      finalHouseRules = house_rules;
    }

    const shouldClearCover = Boolean(data.clear_cover_image || data.clear_cover);
    const shouldClearImages = Boolean(data.clear_images);

    // Cover image protection: only update if explicit clear requested OR valid non-empty string provided
    const safeCoverImage = (cover_image && typeof cover_image === 'string' && cover_image.trim() !== '')
      ? cover_image.trim()
      : null;

    // Images array protection: only update if explicit clear requested OR non-empty array / valid non-[] string provided
    let safeImages = null;
    if (Array.isArray(images) && images.length > 0) {
      safeImages = JSON.stringify(images);
    } else if (typeof images === 'string' && images.trim() !== '' && images.trim() !== '[]') {
      safeImages = images.trim();
    }

    const res = await pool.query(`
      UPDATE properties 
      SET 
        title = COALESCE($1, title),
        description = COALESCE($2, description),
        rent_amount = COALESCE($3, rent_amount),
        bedrooms = COALESCE($4, bedrooms),
        bathrooms = COALESCE($5, bathrooms),
        address_line1 = COALESCE($6, address_line1),
        city = COALESCE($7, city),
        state = COALESCE($8, state),
        property_type = COALESCE($9, property_type),
        cover_image = CASE 
          WHEN $24::boolean = TRUE THEN NULL 
          WHEN $10::text IS NOT NULL THEN $10::text 
          ELSE cover_image 
        END,
        rules = COALESCE($11, rules),
        images = CASE 
          WHEN $25::boolean = TRUE THEN '[]'::text 
          WHEN $12::text IS NOT NULL THEN $12::text 
          ELSE images 
        END,
        is_occupied = COALESCE($13, is_occupied),
        tenant_name = $14,
        tenant_contact = $15,
        lease_start_date = $16,
        available_from = $17,
        rent_period = COALESCE($18, rent_period),
        minimum_income_required = COALESCE($19, minimum_income_required),
        employment_requirement = COALESCE($20, employment_requirement),
        requires_guarantor = COALESCE($21, requires_guarantor),
        house_rules = COALESCE($22, house_rules),
        updated_at = NOW()
      WHERE id = $23
      RETURNING *
    `, [
      title || null,
      description || null,
      safeRent,
      safeBeds,
      safeBaths,
      address_line1 || null,
      city || null,
      state || null,
      property_type || null,
      safeCoverImage,
      rules || null,
      safeImages,
      is_occupied !== undefined ? is_occupied : null,
      tenant_name || null,
      tenant_contact || null,
      safeLeaseStart,
      safeAvailableFrom,
      data.rent_period || null,
      finalMinIncome,
      finalEmpReq,
      finalReqGuarantor,
      finalHouseRules,
      id,
      shouldClearCover,
      shouldClearImages
    ]);

    // Update Amenities safely: only overwrite if non-empty array provided OR explicit clear requested
    if (data.clear_amenities === true) {
      await pool.query('DELETE FROM property_amenities WHERE property_id = $1', [id]);
    } else if (amenities && Array.isArray(amenities) && amenities.length > 0) {
      await pool.query('DELETE FROM property_amenities WHERE property_id = $1', [id]);
      for (const amenity of amenities) {
        if (amenity && typeof amenity === 'string' && amenity.trim()) {
          await pool.query('INSERT INTO property_amenities (property_id, amenity) VALUES ($1, $2)', [id, amenity.trim()]);
        }
      }
    }

    return res.rows[0];
  },

  async updateAmenities(propertyId, amenitiesArray) {
    await pool.query('DELETE FROM property_amenities WHERE property_id = $1', [propertyId]);
    if (amenitiesArray && amenitiesArray.length > 0) {
      for (const amenity of amenitiesArray) {
        await pool.query('INSERT INTO property_amenities (property_id, amenity) VALUES ($1, $2)', [propertyId, amenity]);
      }
    }
  },

  async saveProperty(userId, propertyId) {
    const res = await pool.query(
      'INSERT INTO saved_properties (user_id, property_id) VALUES ($1, $2) ON CONFLICT (user_id, property_id) DO NOTHING RETURNING *',
      [userId, propertyId]
    );
    return res.rows[0];
  },

  async unsaveProperty(userId, propertyId) {
    const res = await pool.query(
      'DELETE FROM saved_properties WHERE user_id = $1 AND property_id = $2 RETURNING *',
      [userId, propertyId]
    );
    return res.rows[0];
  },

  async getSavedProperties(userId) {
    const res = await pool.query(
      `SELECT p.* FROM properties p 
       JOIN saved_properties sp ON p.id = sp.property_id 
       WHERE sp.user_id = $1 AND (p.is_deleted IS FALSE OR p.is_deleted IS NULL)
       ORDER BY sp.created_at DESC`,
      [userId]
    );
    return res.rows;
  },

  async deleteProperty(id, reason = 'Landlord requested deletion') {
    try {
      const res = await pool.query(`
        UPDATE properties 
        SET is_deleted = TRUE,
            deleted_at = NOW(),
            deletion_reason = $2,
            updated_at = NOW()
        WHERE id = $1
        RETURNING *
      `, [id, reason]);
      return res.rows[0];
    } catch (e) {
      await pool.query('DELETE FROM properties WHERE id = $1', [id]);
    }
  },

  async restoreProperty(id, { feeAmount = 0, isFeePaid = true } = {}) {
    const numFee = Number(feeAmount) || 0;
    const feeStatus = numFee === 0 ? 'none' : (isFeePaid ? 'paid' : 'pending');

    const res = await pool.query(`
      UPDATE properties 
      SET is_deleted = FALSE,
          deleted_at = NULL,
          deletion_reason = NULL,
          status = COALESCE(status, 'active_vacant'),
          restoration_fee_amount = $2,
          restoration_fee_status = $3,
          updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `, [id, numFee, feeStatus]);

    return res.rows[0];
  },

  async updatePropertyStatus(id, status) {
    const res = await pool.query(
      'UPDATE properties SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [status, id]
    );
    return res.rows[0];
  },

  async requestDeletion(id, reason) {
    const res = await pool.query(
      'UPDATE properties SET status = $1, deletion_reason = $2, updated_at = NOW() WHERE id = $3 AND (is_occupied = FALSE OR is_occupied IS NULL) RETURNING *',
      ['deletion_requested', reason, id]
    );
    return res.rows[0];
  },

  async requestSuspension(id, reason) {
    const res = await pool.query(
      'UPDATE properties SET status = $1, suspension_reason = $2, updated_at = NOW() WHERE id = $3 AND (is_occupied = FALSE OR is_occupied IS NULL) RETURNING *',
      ['suspension_requested', reason, id]
    );
    return res.rows[0];
  },

  async approveDeletion(id) {
    await pool.query('DELETE FROM properties WHERE id = $1', [id]);
    return { id, deleted: true };
  },

  async rejectDeletion(id) {
    const res = await pool.query(
      'UPDATE properties SET status = $1, deletion_reason = NULL, updated_at = NOW() WHERE id = $2 RETURNING *',
      ['active_vacant', id]
    );
    return res.rows[0];
  },

  async approveSuspension(id) {
    const res = await pool.query(
      'UPDATE properties SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      ['suspended', id]
    );
    return res.rows[0];
  },

  async rejectSuspension(id) {
    const res = await pool.query(
      'UPDATE properties SET status = $1, suspension_reason = NULL, updated_at = NOW() WHERE id = $2 RETURNING *',
      ['active_vacant', id]
    );
    return res.rows[0];
  },

  async getPendingRequests() {
    const res = await pool.query(`
      SELECT p.*, u.first_name || ' ' || u.last_name as landlord_name, u.email as landlord_email
      FROM properties p
      LEFT JOIN users u ON p.landlord_id = u.id
      WHERE p.status IN ('deletion_requested', 'suspension_requested')
      ORDER BY p.updated_at DESC
    `);
    return res.rows;
  }
};
