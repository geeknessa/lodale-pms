import { pool } from '../db/db.js';

export const PropertyModel = {
  async getProperties(queryParams) {
    const { city, search, propertyType } = queryParams;

    let query = `
      SELECT p.*, 
        (SELECT COUNT(*)::int FROM property_units u WHERE u.property_id = p.id) as units_count,
        COALESCE((SELECT json_agg(a.amenity) FROM property_amenities a WHERE a.property_id = p.id), '[]'::json) as fetched_amenities,
        COALESCE((SELECT json_agg(b.* ORDER BY b.created_at ASC) FROM property_blocks b WHERE b.property_id = p.id), '[]'::json) as fetched_blocks,
        COALESCE((SELECT json_agg(u.* ORDER BY u.unit_name ASC) FROM property_units u WHERE u.property_id = p.id), '[]'::json) as fetched_units,
        (SELECT storage_url FROM property_images pi WHERE pi.property_id = p.id AND pi.is_cover = TRUE LIMIT 1) as fetched_cover_image,
        (SELECT json_build_object('id', u.id, 'first_name', u.first_name, 'last_name', u.last_name, 'avatar_url', u.avatar_url, 'id_verification_status', u.id_verification_status, 'address', lp.address, 'location', lp.location, 'phone', u.phone_number, 'email', u.email) FROM users u LEFT JOIN landlord_profiles lp ON lp.user_id = u.id WHERE u.id = p.landlord_id) as landlord_data
      FROM properties p 
      WHERE (p.is_deleted IS FALSE OR p.is_deleted IS NULL)
        AND p.deleted_at IS NULL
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
        COALESCE((SELECT json_agg(b.* ORDER BY b.created_at ASC) FROM property_blocks b WHERE b.property_id = p.id), '[]'::json) as fetched_blocks,
        COALESCE((SELECT json_agg(u.* ORDER BY u.unit_name ASC) FROM property_units u WHERE u.property_id = p.id), '[]'::json) as fetched_units,
        (SELECT rejection_reason FROM listing_approval_queue WHERE property_id = p.id ORDER BY submitted_at DESC LIMIT 1) as fetched_admin_notes,
        (SELECT json_build_object('id', u.id, 'first_name', u.first_name, 'last_name', u.last_name, 'avatar_url', u.avatar_url, 'id_verification_status', u.id_verification_status, 'address', lp.address, 'location', lp.location, 'phone', u.phone_number, 'email', u.email) FROM users u LEFT JOIN landlord_profiles lp ON lp.user_id = u.id WHERE u.id = p.landlord_id) as landlord_data
       FROM properties p 
       WHERE p.landlord_id::text = $1 AND (p.is_deleted IS FALSE OR p.is_deleted IS NULL) AND p.deleted_at IS NULL
       ORDER BY p.created_at DESC`,
      [landlordId]
    );
    return res.rows;
  },

  async findByIdOrSlug(idOrSlug) {
    const res = await pool.query(
      `SELECT p.*, 
        COALESCE((SELECT json_agg(a.amenity) FROM property_amenities a WHERE a.property_id = p.id), '[]'::json) as fetched_amenities,
        COALESCE((SELECT json_agg(b.* ORDER BY b.created_at ASC) FROM property_blocks b WHERE b.property_id = p.id), '[]'::json) as fetched_blocks,
        COALESCE((SELECT json_agg(u.* ORDER BY u.unit_name ASC) FROM property_units u WHERE u.property_id = p.id), '[]'::json) as fetched_units,
        (SELECT storage_url FROM property_images pi WHERE pi.property_id = p.id AND pi.is_cover = TRUE LIMIT 1) as fetched_cover_image,
        (SELECT json_build_object('id', u.id, 'first_name', u.first_name, 'last_name', u.last_name, 'avatar_url', u.avatar_url, 'id_verification_status', u.id_verification_status, 'address', lp.address, 'location', lp.location, 'phone', u.phone_number, 'email', u.email) FROM users u LEFT JOIN landlord_profiles lp ON lp.user_id = u.id WHERE u.id = p.landlord_id) as landlord_data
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

    const validUnits = Array.isArray(units) ? units.filter((u) => u && u.unit_name && String(u.unit_name).trim()) : [];
    const unitBeds = validUnits.map((u) => parseInteger(u.bedrooms, 0)).filter((n) => n > 0);
    const unitBaths = validUnits.map((u) => parseInteger(u.bathrooms, 0)).filter((n) => n > 0);
    const unitRents = validUnits.map((u) => Number(u.rent_amount) || 0).filter((n) => n > 0);

    const finalBedrooms = unitBeds.length > 0 ? Math.max(...unitBeds) : parseInteger(bedrooms, 1);
    const finalBathrooms = unitBaths.length > 0 ? Math.max(...unitBaths) : parseInteger(bathrooms, 1);
    const finalPropertyType = (sanitizedPropertyType || data.property_type || 'single_house').toString().trim().toLowerCase().replace(/\s+/g, '_');

    const rentNum = Number(rent_amount) > 0 ? Number(rent_amount) : (unitRents.length > 0 ? Math.min(...unitRents) : 0);
    const rentKobo = data.rent_amount_kobo !== undefined ? Number(data.rent_amount_kobo) : Math.round(rentNum * 100);
    const rawPropPeriod = String(data.rent_period || validUnits[0]?.rent_period || validUnits[0]?.payment_plan || 'annual').trim().toLowerCase();
    const finalRentPeriod =
      rawPropPeriod === 'annually' || rawPropPeriod === 'yearly' ? 'annual'
        : rawPropPeriod === 'bi-annual' || rawPropPeriod === 'bi-annually' || rawPropPeriod === 'biannual' ? 'bi_annual'
          : rawPropPeriod || 'annual';

    const finalMinIncome =
      minimum_income_required && String(minimum_income_required).trim() !== '' && String(minimum_income_required).trim() !== '0'
        ? String(minimum_income_required).trim()
        : 'No Minimum Income';
    const finalEmpReq =
      employment_requirement && String(employment_requirement).trim() !== ''
        ? String(employment_requirement).trim()
        : 'Any Employment';
    const parsedRulesFallback = typeof rules === 'string' && rules.trim() !== ''
      ? rules.split(',').map((r) => r.trim()).filter(Boolean)
      : [];
    const finalHouseRules = Array.isArray(house_rules) && house_rules.length > 0
      ? JSON.stringify(house_rules)
      : (typeof house_rules === 'string' && house_rules.trim() !== '' && house_rules.trim() !== '[]'
        ? house_rules
        : (parsedRulesFallback.length > 0 ? JSON.stringify(parsedRulesFallback) : '[]'));

    const cleanDocType = ownership_doc_type && String(ownership_doc_type).trim() !== '' ? String(ownership_doc_type).trim() : (ownership_doc ? 'Ownership Proof' : null);
    const cleanOwnershipDoc = ownership_doc
      ? (String(ownership_doc).trim().startsWith('(')
        ? `${cleanDocType || 'Ownership Proof'} ${String(ownership_doc).trim()}`
        : String(ownership_doc).trim())
      : null;

    const computedIsOccupied = validUnits.length > 0
      ? validUnits.every((u) => String(u.status || '').toLowerCase() === 'occupied')
      : Boolean(is_occupied);

    const rawDesc = (description || '').trim();
    const cleanDescription = rawDesc ? rawDesc.charAt(0).toUpperCase() + rawDesc.slice(1) : '';

    const insertRes = await pool.query(`
      INSERT INTO properties (
        landlord_id, title, slug, description, property_type, address, address_line1, city, state, 
        bedrooms, bathrooms, rent_amount, rent_amount_kobo, rent_period, status, ownership_doc, ownership_doc_url, 
        ownership_doc_type, latitude, longitude, rules, images, cover_image,
        is_occupied, tenant_name, tenant_contact, lease_start_date, available_from,
        minimum_income_required, requires_guarantor, employment_requirement, house_rules,
        verification_score, approval_type, risk_level, verification_results, approved_at,
        auto_approve_at
      )
      VALUES ($1, $2, $3, $4, $5, $37, $6, $7, $8, $9, $10, $11, $36, $38, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $34, $35, $28, $29, $30, $31, $32, $33)
      RETURNING *
    `, [
      effectiveLandlordId, title, slug, cleanDescription,
      finalPropertyType, address_line1, city || 'Abuja', state || 'Abuja',
      finalBedrooms, finalBathrooms, rentNum, status || 'pending_review',
      cleanOwnershipDoc, ownership_doc_url || null, cleanDocType,
      latitude ? Number(latitude) : null, longitude ? Number(longitude) : null,
      rules || null,
      images ? (typeof images === 'string' ? images : JSON.stringify(images)) : '[]', cover_image || null,
      computedIsOccupied, tenant_name || null, tenant_contact || null, safeLeaseStart, safeAvailableFrom,
      finalMinIncome, Boolean(requires_guarantor),
      verification_score, approval_type, risk_level,
      typeof verification_results === 'object' && verification_results !== null ? JSON.stringify(verification_results) : verification_results,
      approved_at,
      auto_approve_at,
      finalEmpReq,
      finalHouseRules,
      rentKobo,
      address_line1 || '',
      finalRentPeriod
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
      address_line1, address, city, state, property_type, cover_image, rules, images, amenities,
      blocks, units,
      is_occupied, tenant_name, tenant_contact, lease_start_date, available_from,
      minimum_income_required, minimumIncome,
      employment_requirement, employmentRequirement,
      requires_guarantor, requiresGuarantor,
      house_rules, houseRules
    } = data;

    const parseNumeric = (val) => {
      if (val === undefined || val === null || val === "") return null;
      if (typeof val === 'number') return isNaN(val) ? null : val;
      const str = String(val).trim();
      const cleaned = str.split('-')[0].replace(/[^0-9.]/g, "");
      const parsed = parseFloat(cleaned);
      return isNaN(parsed) ? null : parsed;
    };

    const validUnits = Array.isArray(units) ? units.filter((u) => u && u.unit_name && String(u.unit_name).trim()) : [];
    const unitBeds = validUnits.map((u) => Math.floor(parseNumeric(u.bedrooms) || 0)).filter((n) => n > 0);
    const unitBaths = validUnits.map((u) => Math.floor(parseNumeric(u.bathrooms) || 0)).filter((n) => n > 0);
    const unitRents = validUnits.map((u) => parseNumeric(u.rent_amount) || 0).filter((n) => n > 0);

    // Convert undefined to null for COALESCE to work properly
    const rawRent = rent_amount !== undefined ? rent_amount : price;
    const explicitRent = parseNumeric(rawRent);
    const safeRent = explicitRent !== null && explicitRent > 0
      ? explicitRent
      : (unitRents.length > 0 ? Math.min(...unitRents) : explicitRent);
    const safeRentKobo = safeRent !== null ? Math.round(safeRent * 100) : null;
    const safeBeds = unitBeds.length > 0 ? Math.max(...unitBeds) : parseNumeric(beds !== undefined ? beds : bedrooms);
    const safeBaths = unitBaths.length > 0 ? Math.max(...unitBaths) : parseNumeric(baths !== undefined ? baths : bathrooms);

    const safeLeaseStart = (lease_start_date && typeof lease_start_date === 'string' && lease_start_date.trim() !== "") ? lease_start_date : null;
    const safeAvailableFrom = (available_from && typeof available_from === 'string' && available_from.trim() !== "") ? available_from : null;

    const rawMinInc = minimum_income_required ?? minimumIncome;
    const finalMinIncome = rawMinInc !== undefined && rawMinInc !== null
      ? (String(rawMinInc).trim() === '' || String(rawMinInc).trim() === '0' ? 'No Minimum Income' : String(rawMinInc).trim())
      : null;
    const finalEmpReq = employment_requirement || employmentRequirement || null;
    const finalReqGuarantor = requires_guarantor !== undefined ? Boolean(requires_guarantor) : (requiresGuarantor !== undefined ? Boolean(requiresGuarantor) : null);

    const rawHR = house_rules ?? houseRules;
    let finalHouseRules = null;
    if (Array.isArray(rawHR)) {
      finalHouseRules = JSON.stringify(rawHR);
    } else if (typeof rawHR === 'string') {
      finalHouseRules = rawHR;
    }

    const sanitizedType = property_type
      ? String(property_type).trim().toLowerCase().replace(/\s+/g, '_')
      : null;
    const cleanAddr = (address_line1 || address || '').trim() || null;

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
        rent_amount_kobo = COALESCE($26::bigint, rent_amount_kobo),
        bedrooms = COALESCE($4, bedrooms),
        bathrooms = COALESCE($5, bathrooms),
        address_line1 = COALESCE($6, address_line1),
        address = COALESCE($6, address),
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
        tenant_name = COALESCE($14, tenant_name),
        tenant_contact = COALESCE($15, tenant_contact),
        lease_start_date = COALESCE($16, lease_start_date),
        available_from = COALESCE($17, available_from),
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
      cleanAddr,
      city || null,
      state || null,
      sanitizedType,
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
      shouldClearImages,
      safeRentKobo
    ]);

    // Sync blocks and units when explicitly supplied in update payload
    if (Array.isArray(blocks)) {
      const blockIdMap = {};
      const existingBlocksRes = await pool.query('SELECT * FROM property_blocks WHERE property_id = $1', [id]);
      for (const eb of existingBlocksRes.rows) {
        blockIdMap[String(eb.name || '').trim().toLowerCase()] = eb.id;
      }
      for (const b of blocks) {
        if (!b?.name || !String(b.name).trim()) continue;
        const bKey = String(b.name).trim().toLowerCase();
        if (!blockIdMap[bKey]) {
          const insB = await pool.query(
            'INSERT INTO property_blocks (property_id, name, description) VALUES ($1, $2, $3) RETURNING id',
            [id, String(b.name).trim(), b.description || '']
          );
          blockIdMap[bKey] = insB.rows[0].id;
        }
      }
    }

    if (validUnits.length > 0) {
      const existingBlocksRes = await pool.query('SELECT * FROM property_blocks WHERE property_id = $1', [id]);
      const blockMap = {};
      for (const eb of existingBlocksRes.rows) {
        blockMap[String(eb.name || '').trim().toLowerCase()] = eb.id;
      }
      const existingUnitsRes = await pool.query('SELECT * FROM property_units WHERE property_id = $1', [id]);
      const existingById = new Map(existingUnitsRes.rows.map((eu) => [String(eu.id), eu]));
      const existingByName = new Map(existingUnitsRes.rows.map((eu) => [String(eu.unit_name || '').trim().toLowerCase(), eu]));
      const keptUnitIds = new Set();

      for (const u of validUnits) {
        const uName = String(u.unit_name).trim();
        const match = (u.id && existingById.get(String(u.id))) || existingByName.get(uName.toLowerCase());
        const bId = u.block_name && blockMap[String(u.block_name).trim().toLowerCase()]
          ? blockMap[String(u.block_name).trim().toLowerCase()]
          : (match?.block_id || null);
        const unitImgs = Array.isArray(u.images) ? u.images : (Array.isArray(u.photos) ? u.photos : (match?.images || []));
        const unitRent = Number(u.rent_amount) || safeRent || Number(res.rows[0]?.rent_amount || 0);
        const annualRentKobo = u.annual_rent_kobo !== undefined ? Number(u.annual_rent_kobo) : Math.round(unitRent * 100);
        const rawPlan = String(u.payment_plan || u.rent_period || 'annual').toLowerCase();
        const paymentPlan = rawPlan === 'bi-annual' ? 'bi_annual' : rawPlan === 'annually' ? 'annual' : rawPlan;
        const unitBedsVal = Math.floor(parseNumeric(u.bedrooms) || safeBeds || 1);
        const unitBathsVal = Math.floor(parseNumeric(u.bathrooms) || safeBaths || 1);

        if (match) {
          keptUnitIds.add(String(match.id));
          await pool.query(
            `UPDATE property_units
             SET block_id = $1, unit_name = $2, bedrooms = $3, bathrooms = $4,
                 rent_amount = $5, rent_period = $6, annual_rent_kobo = $7, payment_plan = $8,
                 description = COALESCE($9, description), amenities = COALESCE($10, amenities),
                 rules = COALESCE($11, rules), images = $12, updated_at = NOW()
             WHERE id = $13`,
            [
              bId, uName, unitBedsVal, unitBathsVal,
              unitRent, u.rent_period || paymentPlan, annualRentKobo, paymentPlan,
              u.description ?? null, u.amenities ?? null, u.rules ?? null, unitImgs, match.id
            ]
          );
        } else {
          const insU = await pool.query(
            `INSERT INTO property_units (
               property_id, block_id, unit_name, bedrooms, bathrooms, rent_amount, rent_period,
               annual_rent_kobo, service_charge_kobo, caution_deposit_kobo, payment_plan,
               status, occupancy, description, amenities, rules, images
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0, 0, $9, $10, $10, $11, $12, $13, $14)
             RETURNING id`,
            [
              id, bId, uName, unitBedsVal, unitBathsVal,
              unitRent, u.rent_period || paymentPlan, annualRentKobo, paymentPlan,
              u.status || 'vacant', u.description || '', u.amenities || '', u.rules || '', unitImgs
            ]
          );
          keptUnitIds.add(String(insU.rows[0].id));
        }
      }

      for (const eu of existingUnitsRes.rows) {
        if (!keptUnitIds.has(String(eu.id)) && String(eu.status || eu.occupancy || 'vacant').toLowerCase() !== 'occupied') {
          await pool.query('DELETE FROM property_units WHERE id = $1', [eu.id]).catch(() => { });
        }
      }
    }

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
