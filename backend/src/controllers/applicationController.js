import { pool } from '../db/db.js';
import { dispatchNotification, resolveNotificationsForEntity } from '../services/notificationDispatcher.js';

// @desc    Apply for a property
// @route   POST /api/applications
// @access  Private (Tenant)
export const applyForProperty = async (req, res) => {
  const {
    propertyId,
    unitId = null,
    notes,
    monthlyIncome,
    employmentStatus,
    employerName,
    employer,
    occupation,
    maritalStatus,
    dependants,
    moveInDate,
    preferredMoveInDate,
    guarantorName,
    guarantorPhone,
    guarantorRelationship,
    guarantorEmail,
    idDocName,
    idDocUrl,
    incomeDocName,
    incomeDocUrl,
    unitName,
  } = req.body;
  const tenantId = req.user.id;

  if (!propertyId) {
    return res.status(400).json({ success: false, message: 'Property ID is required' });
  }

  try {
    // 1. Upsert Tenant Profile details if provided
    const safeIncome = (monthlyIncome !== undefined && monthlyIncome !== null && monthlyIncome !== "") ? String(monthlyIncome) : null;
    const safeDependants = (dependants !== undefined && dependants !== "") ? Number(dependants) : null;
    const rawMoveIn = moveInDate || preferredMoveInDate || null;
    const safeMoveIn = rawMoveIn && !Number.isNaN(new Date(rawMoveIn).getTime())
      ? new Date(rawMoveIn).toISOString().slice(0, 10)
      : null;

    await pool.query(
      `INSERT INTO tenant_profiles (
         user_id, monthly_income, employment_status, employer_name, occupation,
         marital_status, number_of_dependants, preferred_move_in_date,
         guarantor_name, guarantor_phone, guarantor_relationship, guarantor_email, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         monthly_income = COALESCE(EXCLUDED.monthly_income, tenant_profiles.monthly_income),
         employment_status = COALESCE(EXCLUDED.employment_status, tenant_profiles.employment_status),
         employer_name = COALESCE(EXCLUDED.employer_name, tenant_profiles.employer_name),
         occupation = COALESCE(EXCLUDED.occupation, tenant_profiles.occupation),
         marital_status = COALESCE(EXCLUDED.marital_status, tenant_profiles.marital_status),
         number_of_dependants = COALESCE(EXCLUDED.number_of_dependants, tenant_profiles.number_of_dependants),
         preferred_move_in_date = COALESCE(EXCLUDED.preferred_move_in_date, tenant_profiles.preferred_move_in_date),
         guarantor_name = COALESCE(EXCLUDED.guarantor_name, tenant_profiles.guarantor_name),
         guarantor_phone = COALESCE(EXCLUDED.guarantor_phone, tenant_profiles.guarantor_phone),
         guarantor_relationship = COALESCE(EXCLUDED.guarantor_relationship, tenant_profiles.guarantor_relationship),
         guarantor_email = COALESCE(EXCLUDED.guarantor_email, tenant_profiles.guarantor_email),
         updated_at = NOW()`,
      [
        tenantId,
        safeIncome,
        employmentStatus || null,
        employerName || employer || null,
        occupation || null,
        maritalStatus || null,
        safeDependants,
        safeMoveIn,
        guarantorName || null,
        guarantorPhone || null,
        guarantorRelationship || null,
        guarantorEmail || null
      ]
    );

    const formPayload = {
      occupation: occupation || null,
      employerName: employerName || employer || null,
      monthlyIncome: safeIncome,
      moveInDate: safeMoveIn,
      guarantorName: guarantorName || null,
      guarantorPhone: guarantorPhone || null,
      guarantorEmail: guarantorEmail || null,
      guarantorRelationship: guarantorRelationship || null,
      idDocName: idDocName || null,
      idDocUrl: idDocUrl || null,
      incomeDocName: incomeDocName || null,
      incomeDocUrl: incomeDocUrl || null,
      unitName: unitName || null,
      notes: notes || null,
    };

    // 2. Insert application record (including unit_id, guarantor snapshot & form payload)
    const newApp = await pool.query(
      `INSERT INTO property_applications (
         property_id, unit_id, tenant_id, notes,
         guarantor_name, guarantor_phone, guarantor_email, form
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
       RETURNING *`,
      [
        propertyId,
        unitId || null,
        tenantId,
        notes || null,
        guarantorName || null,
        guarantorPhone || null,
        guarantorEmail || null,
        JSON.stringify(formPayload),
      ]
    );

    // 3. Dispatch action notification to landlord (and any active assigned managers)
    try {
      const propRes = await pool.query(
        `SELECT title, landlord_id FROM properties WHERE id = $1`,
        [propertyId]
      );
      if (propRes.rows.length > 0) {
        const property = propRes.rows[0];
        const landlordId = property.landlord_id;

        if (landlordId) {
          const tenantRes = await pool.query(
            `SELECT first_name, last_name, email FROM users WHERE id = $1`,
            [tenantId]
          );
          const tenantUser = tenantRes.rows[0];
          const tenantName = tenantUser
            ? `${tenantUser.first_name || ''} ${tenantUser.last_name || ''}`.trim() || tenantUser.email
            : 'A prospective tenant';

          await dispatchNotification({
            userId: landlordId,
            landlordId,
            type: 'application_received',
            eventType: 'application_received',
            kind: 'action',
            category: 'applications',
            title: 'New Rental Application Received',
            body: `${tenantName} submitted an application for "${property.title}".`,
            link: '/dashboard/landlord/applications',
            referenceType: 'application',
            referenceId: newApp.rows[0].id,
            entityType: 'application',
            entityId: newApp.rows[0].id,
          });

          const mgrs = await pool.query(
            `SELECT manager_user_id FROM manager_access
             WHERE landlord_id = $1 AND LOWER(status::text) = 'active' AND deleted_at IS NULL AND manager_user_id IS NOT NULL
               AND (property_ids IS NULL OR cardinality(property_ids) = 0 OR $2::uuid = ANY(property_ids))`,
            [landlordId, propertyId]
          );
          for (const m of mgrs.rows) {
            await dispatchNotification({
              userId: m.manager_user_id,
              landlordId,
              type: 'application_received',
              eventType: 'application_received',
              kind: 'action',
              category: 'applications',
              title: 'New Rental Application Received',
              body: `${tenantName} submitted an application for "${property.title}".`,
              link: '/dashboard/manager/applications',
              referenceType: 'application',
              referenceId: newApp.rows[0].id,
              entityType: 'application',
              entityId: newApp.rows[0].id,
            });
          }
        }
      }
    } catch (notifErr) {
      console.error('Failed to create landlord application notification:', notifErr);
    }

    res.status(201).json({ success: true, application: newApp.rows[0] });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(400).json({ success: false, message: 'You have already applied for this property.' });
    }
    console.error('Apply for property error:', error);
    res.status(500).json({ success: false, message: 'Server error creating application' });
  }
};

// @desc    Get current tenant's applications
// @route   GET /api/applications/me
// @access  Private (Tenant)
export const getMyApplications = async (req, res) => {
  const tenantId = req.user.id;

  try {
    const apps = await pool.query(
      `SELECT 
         a.id, 
         a.tenant_id as "tenantId",
         a.status, 
         a.notes, 
         a.rejection_reason as "rejectionReason",
         a.created_at as date,
         a.property_id as "propertyId",
         p.title as "propertyTitle",
         p.rent_amount as "propertyRentAmount",
         p.rent_period as "propertyRentPeriod",
         p.landlord_id as "landlordId",
         u.first_name as "landlordFirstName",
         u.last_name as "landlordLastName",
         u.avatar_url as "landlordAvatar",
         al.lease_id as "leaseId",
         al.lease_status as "leaseStatus",
         al.tenant_signed_at as "leaseTenantSignedAt",
         al.landlord_signed_at as "leaseLandlordSignedAt",
         ai.invoice_id as "invoiceId",
         ai.invoice_number as "invoiceNumber",
         ai.invoice_amount as "invoiceAmount",
         ai.invoice_status as "invoiceStatus",
         (
           SELECT message FROM chat_messages cm 
           WHERE (cm.sender_id = p.landlord_id AND cm.receiver_id = a.tenant_id)
              OR (cm.sender_id = a.tenant_id AND cm.receiver_id = p.landlord_id)
           ORDER BY cm.created_at DESC LIMIT 1
         ) as "lastMessage"
       FROM property_applications a
       JOIN properties p ON a.property_id = p.id
       JOIN users u ON p.landlord_id = u.id
       LEFT JOIN LATERAL (
         SELECT id as lease_id, status as lease_status, tenant_signed_at, landlord_signed_at
         FROM leases
         WHERE application_id = a.id
         ORDER BY created_at DESC
         LIMIT 1
       ) al ON true
       LEFT JOIN LATERAL (
         SELECT id as invoice_id, invoice_number, grand_total as invoice_amount, status as invoice_status
         FROM rent_invoices
         WHERE application_id = a.id
         ORDER BY created_at DESC
         LIMIT 1
       ) ai ON true
       WHERE a.tenant_id = $1
       ORDER BY a.created_at DESC`,
      [tenantId]
    );

    const formattedApps = apps.rows.map(app => {
      const d = new Date(app.date);
      const isToday = new Date().toDateString() === d.toDateString();
      return {
        ...app,
        date: isToday ? "Today" : d.toLocaleDateString("en-GB", { day: '2-digit', month: 'short', year: 'numeric' })
      };
    });

    res.json({ success: true, applications: formattedApps });
  } catch (error) {
    console.error('Get applications error:', error);
    res.status(500).json({ success: false, message: 'Server error fetching applications' });
  }
};

// @desc    Get all applications for a landlord's properties
// @route   GET /api/applications/landlord
// @access  Private (Landlord)
export const getLandlordApplications = async (req, res) => {
  const landlordId = req.scope?.landlordId || req.user.effectiveLandlordId || req.user.id;
  const allowedProps = req.scope?.allowedPropertyIds || null;

  try {
    const apps = await pool.query(
      `SELECT 
         a.id, 
         a.status, 
         a.notes, 
         a.rejection_reason,
         a.created_at,
         a.property_id,
         a.unit_id,
         a.tenant_id,
         a.form,
         a.guarantor_name as app_guarantor_name,
         a.guarantor_phone as app_guarantor_phone,
         a.guarantor_email as app_guarantor_email,
         a.info_request_message,
         a.info_response,
         a.manager_recommendation,
         a.manager_recommendation_note,
         p.title as property_title,
         p.rent_amount as property_rent_amount,
         p.rent_period as property_rent_period,
         COALESCE(p.minimum_income_required::text, '0') as minimum_income_required,
         COALESCE(p.requires_guarantor, false) as requires_guarantor,
         u.first_name,
         u.last_name,
         u.email,
         COALESCE(u.phone_number, u.phone) as tenant_phone,
         u.avatar_url,
         tp.occupation,
         tp.employer_name,
         tp.employment_status,
         tp.monthly_income,
         tp.marital_status,
         tp.number_of_dependants,
         tp.preferred_move_in_date,
         tp.guarantor_name,
         tp.guarantor_phone,
         tp.guarantor_relationship,
         tp.guarantor_email,
         al.active_lease_end_date,
         al.active_lease_property_title,
         app_lease.lease_id,
         app_lease.lease_status,
         app_lease.lease_tenant_signed_at,
         app_lease.lease_landlord_signed_at
       FROM property_applications a
       JOIN properties p ON a.property_id = p.id
       JOIN users u ON a.tenant_id = u.id
       LEFT JOIN tenant_profiles tp ON u.id = tp.user_id
       LEFT JOIN LATERAL (
         SELECT l.end_date as active_lease_end_date, lp.title as active_lease_property_title
         FROM leases l
         JOIN properties lp ON l.property_id = lp.id
         WHERE l.tenant_id = a.tenant_id AND l.status::text IN ('active', 'leased', 'signed')
         ORDER BY l.end_date DESC
         LIMIT 1
       ) al ON true
       LEFT JOIN LATERAL (
         SELECT id as lease_id, status as lease_status, tenant_signed_at as lease_tenant_signed_at, landlord_signed_at as lease_landlord_signed_at
         FROM leases
         WHERE application_id = a.id
         ORDER BY created_at DESC
         LIMIT 1
       ) app_lease ON true
       LEFT JOIN LATERAL (
         SELECT id as invoice_id, invoice_number, grand_total as invoice_amount, status as invoice_status
         FROM rent_invoices
         WHERE application_id = a.id
         ORDER BY created_at DESC
         LIMIT 1
       ) app_invoice ON true
       WHERE p.landlord_id = $1
         AND ($2::uuid[] IS NULL OR a.property_id = ANY($2::uuid[]))
       ORDER BY a.created_at DESC`,
      [landlordId, allowedProps]
    );

    const formattedApps = apps.rows.map((app) => {
      let activeLease = null;
      if (app.active_lease_property_title) {
        activeLease = {
          propertyTitle: app.active_lease_property_title,
          endDate: app.active_lease_end_date,
          formattedEndDate: app.active_lease_end_date ? new Date(app.active_lease_end_date).toLocaleDateString("en-GB", { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A'
        };
      }

      const form = app.form && typeof app.form === 'object' ? app.form : {};
      const fullName = `${app.first_name || ''} ${app.last_name || ''}`.trim() || app.email || 'Applicant';
      const effOccupation = form.occupation || app.occupation || null;
      const effEmployer = form.employerName || app.employer_name || null;
      const effIncome = form.monthlyIncome || app.monthly_income || null;
      const effMoveIn = form.moveInDate || app.preferred_move_in_date || null;
      const effGuarantorName = app.app_guarantor_name || form.guarantorName || app.guarantor_name || null;
      const effGuarantorPhone = app.app_guarantor_phone || form.guarantorPhone || app.guarantor_phone || null;
      const effGuarantorEmail = app.app_guarantor_email || form.guarantorEmail || app.guarantor_email || null;
      const effGuarantorRel = form.guarantorRelationship || app.guarantor_relationship || null;

      return {
        id: app.id,
        property_id: app.property_id,
        propertyId: app.property_id,
        property_title: app.property_title,
        propertyTitle: app.property_title,
        propertyRentAmount: app.property_rent_amount,
        propertyRentPeriod: app.property_rent_period,
        tenant_id: app.tenant_id,
        tenantId: app.tenant_id,
        first_name: app.first_name,
        last_name: app.last_name,
        tenant_first_name: app.first_name,
        tenant_last_name: app.last_name,
        tenant_name: fullName,
        email: app.email,
        phone: app.tenant_phone || null,
        occupation: effOccupation,
        employer_name: effEmployer,
        employment_status: app.employment_status || null,
        monthly_income: effIncome ? Number(effIncome) : null,
        preferred_move_in_date: effMoveIn,
        guarantor_name: effGuarantorName,
        guarantor_phone: effGuarantorPhone,
        guarantor_email: effGuarantorEmail,
        guarantor_relationship: effGuarantorRel,
        form,
        status: app.status,
        notes: app.notes || form.notes || null,
        rejectionReason: app.rejection_reason,
        created_at: app.created_at,
        createdAt: app.created_at,
        date: new Date(app.created_at).toLocaleDateString("en-GB", { day: '2-digit', month: 'short', year: 'numeric' }),
        activeLease,
        leaseId: app.lease_id,
        leaseStatus: app.lease_status,
        leaseTenantSignedAt: app.lease_tenant_signed_at,
        leaseLandlordSignedAt: app.lease_landlord_signed_at,
        propertyRequirements: {
          minimumIncome: parseFloat(app.minimum_income_required) || 0,
          requiresGuarantor: Boolean(app.requires_guarantor)
        },
        tenant: {
          firstName: app.first_name,
          lastName: app.last_name,
          name: fullName,
          email: app.email,
          phone: app.tenant_phone || null,
          avatar: app.avatar_url,
          occupation: effOccupation,
          employerName: effEmployer,
          employmentStatus: app.employment_status,
          monthlyIncome: parseFloat(effIncome) || 0,
          preferredMoveInDate: effMoveIn,
          maritalStatus: app.marital_status,
          dependants: app.number_of_dependants,
          guarantorName: effGuarantorName,
          guarantorPhone: effGuarantorPhone,
          guarantorRelationship: effGuarantorRel,
          guarantorEmail: effGuarantorEmail
        }
      };
    });

    res.json({ success: true, applications: formattedApps });
  } catch (error) {
    console.error('Get landlord applications error:', error);
    res.status(500).json({ success: false, message: 'Server error fetching applications' });
  }
};

// @desc    Update application status
// @route   PATCH /api/applications/:id/status
// @access  Private (Landlord)
export const updateApplicationStatus = async (req, res) => {
  const { id } = req.params;
  const { status, rejectionReason } = req.body;
  const landlordId = req.scope?.landlordId || req.user.id;

  if (!status) {
    return res.status(400).json({ success: false, message: 'Status is required' });
  }

  try {
    // Verify the landlord owns the property this application is for
    const checkOwnership = await pool.query(
      `SELECT p.landlord_id, a.tenant_id, a.property_id, a.status as current_status, p.title as property_title
       FROM property_applications a
       JOIN properties p ON a.property_id = p.id
       WHERE a.id = $1`,
      [id]
    );

    if (checkOwnership.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Application not found' });
    }

    const { landlord_id, tenant_id, property_id, current_status, property_title } = checkOwnership.rows[0];

    if (String(landlord_id) !== String(landlordId)) {
      return res.status(403).json({ success: false, message: 'Not authorized to update this application' });
    }
    if (req.scope?.allowedPropertyIds && !req.scope.allowedPropertyIds.map(String).includes(String(property_id))) {
      return res.status(403).json({ success: false, message: 'Property is outside your assigned manager scope.' });
    }

    // If status is identical, do not trigger duplicate notifications or redundant updates
    if (current_status === status) {
      const existing = await pool.query('SELECT * FROM property_applications WHERE id = $1', [id]);
      return res.json({ success: true, application: existing.rows[0] });
    }

    const updatedApp = await pool.query(
      `UPDATE property_applications 
       SET status = $1, rejection_reason = $2, updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING *`,
      [status, rejectionReason || null, id]
    );

    await resolveNotificationsForEntity(pool, 'application', id);

    // Notify the tenant about the application update
    try {
      const isApproved = status === 'approved';
      const isRejected = status === 'rejected';
      const title = isApproved
        ? 'Application Approved'
        : isRejected
          ? 'Application Update: Not Approved'
          : `Application Status: ${status.charAt(0).toUpperCase() + status.slice(1)}`;

      const message = isApproved
        ? `Your rental application for "${property_title}" has been approved by the landlord.`
        : isRejected
          ? `Your application for "${property_title}" was not approved.${rejectionReason ? ` Reason: ${rejectionReason}` : ''}`
          : `Your application status for "${property_title}" has been updated to ${status}.`;

      await dispatchNotification({
        userId: tenant_id,
        type: isApproved ? 'offer_received' : isRejected ? 'application_rejected' : 'application_update',
        eventType: 'application_status',
        kind: isApproved ? 'action' : 'update',
        category: 'applications',
        title,
        body: message,
        link: '/dashboard/tenant/applications',
        referenceType: 'application',
        referenceId: id,
        entityType: 'application',
        entityId: id,
      });
    } catch (notifErr) {
      console.error('Failed to notify tenant of application update:', notifErr);
    }

    res.json({ success: true, application: updatedApp.rows[0] });
  } catch (error) {
    console.error('Update application status error:', error);
    res.status(500).json({ success: false, message: 'Server error updating application status' });
  }
};

// @desc    Withdraw/Cancel an application
// @route   DELETE /api/applications/:id
// @access  Private (Tenant)
export const withdrawApplication = async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body || {};
  const tenantId = req.user.id;

  try {
    const appCheck = await pool.query(
      `SELECT pa.id, pa.status, pa.property_id, p.landlord_id, p.title as property_title, 
              u.first_name, u.last_name 
       FROM property_applications pa
       JOIN properties p ON pa.property_id = p.id
       LEFT JOIN users u ON pa.tenant_id = u.id
       WHERE pa.id = $1 AND pa.tenant_id = $2`,
      [id, tenantId]
    );

    let app = appCheck.rows[0];
    if (!app) {
      const simpleCheck = await pool.query('SELECT id, status FROM property_applications WHERE id = $1 AND tenant_id = $2', [id, tenantId]);
      if (simpleCheck.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Application not found or not owned by you' });
      }
      app = simpleCheck.rows[0];
    }

    // Leased / active tenancies cannot be withdrawn
    if (app.status === 'leased' || app.status === 'active' || app.status === 'Leased') {
      return res.status(400).json({ success: false, message: 'Cannot withdraw an application for an active tenancy/leased property.' });
    }

    // Auto-create notification message in landlord chat thread if landlord ID is present
    if (app.landlord_id) {
      try {
        const tenantName = `${app.first_name || ''} ${app.last_name || ''}`.trim() || 'Tenant';
        const withdrawalMsg = `[APPLICATION WITHDRAWN]\nProperty: ${app.property_title || 'Listing'}\nTenant: ${tenantName}\nReason for Withdrawal: ${reason || 'No specific reason provided.'}`;

        await pool.query(
          `INSERT INTO chat_messages (sender_id, receiver_id, property_id, message)
           VALUES ($1, $2, $3, $4)`,
          [tenantId, app.landlord_id, app.property_id, withdrawalMsg]
        );

        await pool.query(
          `INSERT INTO notifications (user_id, title, message, type, reference_type, reference_id)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            app.landlord_id,
            'Application Withdrawn',
            `${tenantName} has withdrawn their application for "${app.property_title || 'Listing'}".`,
            'info',
            'application',
            id
          ]
        );
      } catch (msgErr) {
        console.warn('Could not auto-insert withdrawal message:', msgErr.message);
      }
    }

    // Unlink any leases referencing this application before deleting
    try {
      await pool.query('UPDATE leases SET application_id = NULL WHERE application_id = $1', [id]);
    } catch (lErr) {
      console.warn('Could not unlink lease application_id:', lErr.message);
    }

    // Delete application
    await pool.query('DELETE FROM property_applications WHERE id = $1', [id]);

    res.json({ success: true, message: 'Application withdrawn successfully.' });
  } catch (error) {
    console.error('Withdraw application error:', error);
    res.status(500).json({ success: false, message: 'Server error withdrawing application: ' + (error.message || '') });
  }
};

// @desc    Delete application (landlord only, e.g. for declined/withdrawn apps)
// @route   DELETE /api/applications/landlord/:id
// @access  Private (Landlord)
export const deleteLandlordApplication = async (req, res) => {
  const { id } = req.params;
  const landlordId = req.user.id;

  try {
    const checkApp = await pool.query(
      `SELECT a.id, a.status 
       FROM property_applications a
       JOIN properties p ON a.property_id = p.id
       WHERE a.id = $1 AND p.landlord_id = $2`,
      [id, landlordId]
    );

    let app = checkApp.rows[0];
    if (!app) {
      const existsCheck = await pool.query('SELECT id FROM property_applications WHERE id = $1', [id]);
      if (existsCheck.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Application not found' });
      }
      return res.status(403).json({ success: false, message: 'Forbidden: You do not have permission to delete this application' });
    }

    if (app && (app.status === 'leased' || app.status === 'active')) {
      return res.status(400).json({ success: false, message: 'Cannot delete an application with an active lease.' });
    }

    // 1. Unlink any leases referencing this application
    try {
      await pool.query('UPDATE leases SET application_id = NULL WHERE application_id = $1', [id]);
    } catch (lErr) {
      console.warn('Could not unlink lease application_id:', lErr.message);
    }

    // 2. Delete application
    await pool.query('DELETE FROM property_applications WHERE id = $1', [id]);

    res.json({ success: true, message: 'Application deleted successfully.' });
  } catch (error) {
    console.error('Delete landlord application error:', error);
    res.status(500).json({ success: false, message: 'Server error deleting application: ' + (error.message || '') });
  }
};
