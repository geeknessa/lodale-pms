import { pool } from '../db/db.js';

export const generateLease = async (req, res) => {
  try {
    const {
      propertyId,
      tenantId,
      applicationId,
      startDate,
      endDate,
      rentAmount,
      rentPeriod,
      securityDeposit,
      customClauses,
      includePets,
      includeSmoking,
      includeLateFee
    } = req.body;
    const landlordId = req.scope?.landlordId || req.user.id; // from authMiddleware / resolveScope

    // Basic validation
    if (!propertyId || !tenantId || !startDate || !endDate || rentAmount === undefined || rentAmount === null || Number(rentAmount) <= 0 || !rentPeriod) {
      return res.status(400).json({ error: 'Missing required lease fields' });
    }

    // User-chosen dates validation: real dates, end date after start date
    const parsedStart = new Date(startDate);
    const parsedEnd = new Date(endDate);
    if (isNaN(parsedStart.getTime()) || isNaN(parsedEnd.getTime())) {
      return res.status(400).json({ error: 'Lease start and end dates must be valid dates' });
    }
    if (parsedEnd <= parsedStart) {
      return res.status(400).json({ error: 'Lease end date must be after lease start date' });
    }

    // Verify landlord owns the property
    const propertyCheck = await pool.query('SELECT id FROM properties WHERE id = $1 AND landlord_id = $2', [propertyId, landlordId]);
    if (propertyCheck.rowCount === 0) {
      return res.status(403).json({ error: 'Unauthorized or property not found' });
    }

    const rentNum = Number(rentAmount);
    const rentKobo = Math.round(rentNum * 100);
    const depositNum = Number(securityDeposit || 0);
    const depositKobo = Math.round(depositNum * 100);
    const periodLower = String(rentPeriod || 'annually').toLowerCase();
    const periodEnum =
      periodLower.includes('month') && !periodLower.includes('3')
        ? 'MONTHLY'
        : periodLower.includes('3') || periodLower.includes('quarter')
          ? 'QUARTERLY'
          : periodLower.includes('bi')
            ? 'BI_ANNUAL'
            : 'ANNUAL';
    const paymentPlan =
      periodEnum === 'MONTHLY'
        ? 'monthly'
        : periodEnum === 'QUARTERLY'
          ? 'quarterly'
          : periodEnum === 'BI_ANNUAL'
            ? 'bi_annual'
            : 'annual';

    // Begin transaction
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Update existing draft lease for this application if one was auto-created on approval
      let leaseRes;
      if (applicationId) {
        const existingDraft = await client.query(
          `SELECT id FROM leases WHERE application_id = $1 AND deleted_at IS NULL AND status = 'draft' ORDER BY created_at DESC LIMIT 1`,
          [applicationId]
        );
        if (existingDraft.rowCount > 0) {
          leaseRes = await client.query(
            `UPDATE leases
             SET start_date = $1,
                 end_date = $2,
                 rent_amount = $3,
                 rent_kobo = $4,
                 annual_rent_kobo = $4,
                 rent_period = $5,
                 period = $6::"RentPeriod",
                 payment_plan = $7,
                 security_deposit = $8,
                 security_deposit_kobo = $9,
                 caution_deposit_kobo = $9,
                 custom_clauses = $10,
                 include_pets = $11,
                 include_smoking = $12,
                 include_late_fee = $13,
                 landlord_signed_at = COALESCE(landlord_signed_at, NOW()),
                 updated_at = NOW()
             WHERE id = $14
             RETURNING *`,
            [
              startDate, endDate, rentNum, rentKobo, rentPeriod, periodEnum, paymentPlan,
              depositNum, depositKobo, customClauses || null, Boolean(includePets), Boolean(includeSmoking), Boolean(includeLateFee),
              existingDraft.rows[0].id
            ]
          );
        }
      }

      if (!leaseRes) {
        // Create lease (automatically pre-signed by generating landlord)
        const insertLease = `
          INSERT INTO leases (
            property_id, tenant_id, landlord_id, application_id, 
            start_date, end_date, rent_amount, rent_kobo, annual_rent_kobo,
            rent_period, period, payment_plan, security_deposit, security_deposit_kobo, caution_deposit_kobo,
            custom_clauses, include_pets, include_smoking, include_late_fee,
            status, landlord_signed_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8, $9, $10::"RentPeriod", $11, $12, $13, $13, $14, $15, $16, $17, 'draft', NOW())
          RETURNING *;
        `;
        leaseRes = await client.query(insertLease, [
          propertyId, tenantId, landlordId, applicationId || null,
          startDate, endDate, rentNum, rentKobo, rentPeriod, periodEnum, paymentPlan,
          depositNum, depositKobo, customClauses || null, Boolean(includePets), Boolean(includeSmoking), Boolean(includeLateFee)
        ]);
      }

      // If tied to an application, update application status
      if (applicationId) {
        await client.query("UPDATE property_applications SET status = 'approved' WHERE id = $1", [applicationId]);
      }

      await client.query('COMMIT');

      // Notify the tenant about the new lease agreement
      try {
        const propRes = await pool.query('SELECT title FROM properties WHERE id = $1', [propertyId]);
        const propTitle = propRes.rows[0]?.title || 'Property';
        await pool.query(
          `INSERT INTO notifications (user_id, title, message, type, reference_type, reference_id)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            tenantId,
            'New Lease Agreement Ready',
            `A new lease agreement for "${propTitle}" has been prepared and signed by the landlord. Please review and sign.`,
            'lease',
            'lease',
            leaseRes.rows[0].id
          ]
        );
      } catch (notifErr) {
        console.warn('Failed to notify tenant of generated lease:', notifErr.message);
      }

      res.status(201).json({ message: 'Lease generated successfully', lease: leaseRes.rows[0] });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Error generating lease:', error);
    res.status(500).json({ error: 'Server error generating lease' });
  }
};

export const signLease = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const role = req.user.role || req.user.primary_role;
    const ip = req.ip || req.connection?.remoteAddress || '0.0.0.0';

    // Fetch lease
    const leaseRes = await pool.query('SELECT * FROM leases WHERE id = $1', [id]);
    if (leaseRes.rowCount === 0) {
      return res.status(404).json({ error: 'Lease not found' });
    }
    const lease = leaseRes.rows[0];

    // Check authorization
    if (lease.landlord_id !== userId && lease.tenant_id !== userId) {
      return res.status(403).json({ error: 'Unauthorized to sign this lease' });
    }

    let updateQuery = '';
    let updateParams = [];

    if (lease.landlord_id === userId) {
      if (lease.landlord_signed_at) return res.status(400).json({ error: 'Already signed by landlord' });
      updateQuery = 'UPDATE leases SET landlord_signed_at = NOW(), landlord_signature_ip = $1 WHERE id = $2 RETURNING *';
      updateParams = [ip, id];
    } else if (lease.tenant_id === userId) {
      if (lease.tenant_signed_at) return res.status(400).json({ error: 'Already signed by tenant' });
      updateQuery = 'UPDATE leases SET tenant_signed_at = NOW(), tenant_signature_ip = $1 WHERE id = $2 RETURNING *';
      updateParams = [ip, id];
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const updatedRes = await client.query(updateQuery, updateParams);
      const updatedLease = updatedRes.rows[0];

      // Check if both signed
      if (updatedLease.landlord_signed_at && updatedLease.tenant_signed_at) {
        // Transition lease status to 'signed' awaiting initial rent payment
        await client.query("UPDATE leases SET status = 'signed' WHERE id = $1", [id]);

        // Update application status to 'approved'
        if (updatedLease.application_id) {
          await client.query("UPDATE property_applications SET status = 'approved' WHERE id = $1", [updatedLease.application_id]);
        }

        // Calculate billing period end date
        const startDate = new Date(updatedLease.start_date);
        const endDate = new Date(startDate);
        if (updatedLease.rent_period === 'monthly') {
          endDate.setMonth(endDate.getMonth() + 1);
        } else {
          endDate.setFullYear(endDate.getFullYear() + 1);
        }

        // Generate the first rent invoice (unpaid)
        await client.query(
          `INSERT INTO rent_invoices (lease_id, amount, due_date, status, billing_period_start, billing_period_end)
           VALUES ($1, $2, $3, 'unpaid', $4, $5)`,
          [
            id,
            updatedLease.rent_amount,
            updatedLease.start_date,
            updatedLease.start_date,
            endDate.toISOString().split('T')[0]
          ]
        );
      }

      await client.query('COMMIT');

      const finalLeaseRes = await pool.query('SELECT * FROM leases WHERE id = $1', [id]);
      const currentLease = finalLeaseRes.rows[0];

      // Send real database notifications based on who signed
      try {
        const propRes = await pool.query('SELECT title FROM properties WHERE id = $1', [currentLease.property_id]);
        const propTitle = propRes.rows[0]?.title || 'Property';

        if (currentLease.landlord_signed_at && currentLease.tenant_signed_at) {
          // Tenancy finalized: notify both
          await pool.query(
            `INSERT INTO notifications (user_id, title, message, type, reference_type, reference_id)
             VALUES ($1, $2, $3, $4, $5, $6), ($7, $8, $9, $10, $11, $12)`,
            [
              currentLease.tenant_id,
              'Lease Agreement Finalized',
              `Your lease for "${propTitle}" is fully executed! Your first rent invoice is ready for payment.`,
              'success',
              'lease',
              id,
              currentLease.landlord_id,
              'Lease Agreement Finalized',
              `Lease agreement for "${propTitle}" has been signed by all parties.`,
              'success',
              'lease',
              id
            ]
          );
        } else if (role === 'tenant' || userId === currentLease.tenant_id) {
          await pool.query(
            `INSERT INTO notifications (user_id, title, message, type, reference_type, reference_id)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [
              currentLease.landlord_id,
              'Lease Signed by Tenant',
              `Tenant has signed the lease agreement for "${propTitle}".`,
              'lease',
              'lease',
              id
            ]
          );
        } else {
          await pool.query(
            `INSERT INTO notifications (user_id, title, message, type, reference_type, reference_id)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [
              currentLease.tenant_id,
              'Lease Signed by Landlord',
              `Landlord has signed the lease agreement for "${propTitle}".`,
              'lease',
              'lease',
              id
            ]
          );
        }
      } catch (notifErr) {
        console.warn('Failed to dispatch lease signing notification:', notifErr.message);
      }

      res.json({ message: 'Lease signed successfully', lease: currentLease });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Error signing lease:', error);
    res.status(500).json({ error: 'Server error signing lease' });
  }
};

export const getMyLeases = async (req, res) => {
  try {
    const userId = req.user.id;
    const role = req.user.role || req.user.primary_role;

    let query = '';
    let params = [userId];

    if (role === 'landlord' || role === 'manager' || role === 'admin') {
      const landlordId = req.scope?.landlordId || userId;
      const allowedProps = req.scope?.allowedPropertyIds || null;
      params = [landlordId, allowedProps];
      query = `
        SELECT l.*,
               (l.landlord_signed_at IS NOT NULL) AS landlord_signed,
               (l.tenant_signed_at IS NOT NULL) AS tenant_signed,
               (SELECT ls.typed_name FROM lease_signatures ls WHERE ls.lease_id = l.id AND ls.signer_role = 'landlord' ORDER BY ls.signed_at DESC LIMIT 1) AS landlord_signature_name,
               (SELECT ls.typed_name FROM lease_signatures ls WHERE ls.lease_id = l.id AND ls.signer_role = 'tenant' ORDER BY ls.signed_at DESC LIMIT 1) AS tenant_signature_name,
               p.title as property_title, p.address_line1 as property_address, p.state as property_location, p.city as property_city, p.cover_image, p.images as property_images,
               t.first_name || ' ' || t.last_name as tenant_name, t.email as tenant_email,
               COALESCE(t.phone, t.phone_number) as tenant_phone,
               t.id_verification_status as tenant_id_verification_status,
               t.settings_json as tenant_settings,
               tp.occupation as tenant_occupation,
               COALESCE(tp.employer_name, tp.employer) as tenant_employer,
               COALESCE(tp.monthly_income::text, (tp.monthly_income_kobo / 100.0)::text) as tenant_monthly_income,
               tp.employment_status as tenant_employment_status,
               tp.preferred_move_in_date as tenant_preferred_move_in_date,
               pa.form as application_form,
               COALESCE(pa.guarantor_name, tp.guarantor_name) as guarantor_name,
               COALESCE(pa.guarantor_phone, tp.guarantor_phone) as guarantor_phone,
               COALESCE(pa.guarantor_email, tp.guarantor_email) as guarantor_email,
               tp.guarantor_relationship as guarantor_relationship,
               pa.guarantor_confirmation_status,
               COALESCE(NULLIF(tp.emergency_contact_name, ''), NULLIF(tp.emergency_name, '')) as emergency_contact_name,
               COALESCE(NULLIF(tp.emergency_contact_phone, ''), NULLIF(tp.emergency_phone, '')) as emergency_contact_phone,
               COALESCE(NULLIF(tp.emergency_contact_relationship, ''), NULLIF(tp.emergency_relationship, '')) as emergency_contact_relationship,
               pa.occupants as application_occupants,
               pa.notes as application_notes,
               pa.rental_history as application_rental_history,
               pa.submitted_at as application_submitted_at,
               ld.first_name || ' ' || ld.last_name as landlord_name, ld.email as landlord_email,
               ld.settings_json->'invoice_branding' as landlord_branding
        FROM leases l
        JOIN properties p ON l.property_id = p.id
        JOIN users t ON l.tenant_id = t.id
        JOIN users ld ON l.landlord_id = ld.id
        LEFT JOIN property_applications pa ON l.application_id = pa.id
        LEFT JOIN tenant_profiles tp ON l.tenant_id = tp.user_id
        WHERE l.landlord_id = $1
          AND ($2::uuid[] IS NULL OR l.property_id = ANY($2::uuid[]))
        ORDER BY l.created_at DESC
      `;
    } else {
      query = `
        SELECT l.*,
               (l.landlord_signed_at IS NOT NULL) AS landlord_signed,
               (l.tenant_signed_at IS NOT NULL) AS tenant_signed,
               (SELECT ls.typed_name FROM lease_signatures ls WHERE ls.lease_id = l.id AND ls.signer_role = 'landlord' ORDER BY ls.signed_at DESC LIMIT 1) AS landlord_signature_name,
               (SELECT ls.typed_name FROM lease_signatures ls WHERE ls.lease_id = l.id AND ls.signer_role = 'tenant' ORDER BY ls.signed_at DESC LIMIT 1) AS tenant_signature_name,
               ten.status as tenancy_status,
               p.title as property_title, p.property_type, p.address_line1 as property_address, p.state as property_location, p.city as property_city, p.cover_image, p.images as property_images,
               ld.first_name || ' ' || ld.last_name as landlord_name, ld.email as landlord_email,
               ld.settings_json->'invoice_branding' as landlord_branding
        FROM leases l
        JOIN properties p ON l.property_id = p.id
        JOIN users ld ON l.landlord_id = ld.id
        LEFT JOIN tenancies ten ON l.tenancy_id = ten.id
        WHERE l.tenant_id = $1
        ORDER BY l.created_at DESC
      `;
    }

    const leases = await pool.query(query, params);
    res.json({ leases: leases.rows });
  } catch (error) {
    console.error('Error fetching leases:', error);
    res.status(500).json({ error: 'Server error fetching leases' });
  }
};

export const getLeaseById = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const leaseRes = await pool.query(`
      SELECT l.*,
             (l.landlord_signed_at IS NOT NULL) AS landlord_signed,
             (l.tenant_signed_at IS NOT NULL) AS tenant_signed,
             (SELECT ls.typed_name FROM lease_signatures ls WHERE ls.lease_id = l.id AND ls.signer_role = 'landlord' ORDER BY ls.signed_at DESC LIMIT 1) AS landlord_signature_name,
             (SELECT ls.typed_name FROM lease_signatures ls WHERE ls.lease_id = l.id AND ls.signer_role = 'tenant' ORDER BY ls.signed_at DESC LIMIT 1) AS tenant_signature_name,
             p.title as property_title, p.address_line1 as property_address, p.city as property_city, p.cover_image, p.images as property_images,
             t.first_name || ' ' || t.last_name as tenant_name, t.email as tenant_email,
             ld.first_name || ' ' || ld.last_name as landlord_name, ld.email as landlord_email,
             ld.settings_json->'invoice_branding' as landlord_branding
      FROM leases l
      JOIN properties p ON l.property_id = p.id
      JOIN users t ON l.tenant_id = t.id
      JOIN users ld ON l.landlord_id = ld.id
      WHERE l.id = $1
    `, [id]);

    if (leaseRes.rowCount === 0) {
      return res.status(404).json({ error: 'Lease not found' });
    }

    const lease = leaseRes.rows[0];
    const role = req.user.role || req.user.primary_role;

    // Auth check: must be landlord, tenant or admin
    if (role !== 'admin' && lease.landlord_id !== userId && lease.tenant_id !== userId) {
      return res.status(403).json({ error: 'Unauthorized to view this lease' });
    }

    res.json({ lease });
  } catch (error) {
    console.error('Error fetching lease:', error);
    res.status(500).json({ error: 'Server error fetching lease' });
  }
};

export const updateLeaseStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const userId = req.user.id;
    const role = req.user.role || req.user.primary_role;

    if (!status) {
      return res.status(400).json({ error: 'Status is required' });
    }

    const leaseRes = await pool.query('SELECT * FROM leases WHERE id = $1', [id]);
    if (leaseRes.rowCount === 0) {
      return res.status(404).json({ error: 'Lease not found' });
    }

    const lease = leaseRes.rows[0];

    // Auth check: landlord of this lease or admin can end/update the lease status
    if (role !== 'admin' && lease.landlord_id !== userId) {
      return res.status(403).json({ error: 'Unauthorized to modify this lease' });
    }

    const targetStatus = String(status).toLowerCase();
    if (['active', 'fully_signed', 'executed', 'ready_for_move_in'].includes(targetStatus)) {
      if (!lease.tenant_signed_at || !lease.landlord_signed_at) {
        return res.status(409).json({
          error: 'Both tenant and landlord must sign the lease before it can start or be marked fully signed.',
        });
      }
    }

    const updated = await pool.query(
      'UPDATE leases SET status = $1 WHERE id = $2 RETURNING *',
      [status, id]
    );

    res.json({ message: 'Lease status updated', lease: updated.rows[0] });
  } catch (error) {
    console.error('Error updating lease status:', error);
    res.status(500).json({ error: 'Server error updating lease' });
  }
};
