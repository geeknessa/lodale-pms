import { pool } from '../db/db.js';
import { dispatchNotification, resolveNotificationsForEntity } from '../services/notificationDispatcher.js';

// @desc    Create a maintenance request (tenant only)
// @route   POST /api/maintenance
export const createRequest = async (req, res) => {
  try {
    let propertyId = req.body.propertyId || req.body.property_id || null;
    let unitId = req.body.unitId || req.body.unit_id || null;
    const title = req.body.title || req.body.issue_title || 'Maintenance Request';
    const category = req.body.category || 'General';
    const description = req.body.description;
    const urgency = req.body.urgency || req.body.priority || 'normal';
    const priority =
      req.body.priority ||
      (String(urgency).toLowerCase() === 'normal' ? 'medium' : String(urgency).toLowerCase());
    const tenant_handled = req.body.tenant_handled || false;
    const cost = req.body.cost;
    const tenantId = req.user.id;
    const rawAttachments = Array.isArray(req.body.attachments)
      ? req.body.attachments
      : Array.isArray(req.body.photos)
        ? req.body.photos
        : [];

    let leaseId = null;
    let tenancyId = null;
    let landlordId = null;

    if (!propertyId) {
      // Auto-resolve from tenant's active / ready tenancy or signed lease
      const tenRes = await pool.query(
        `SELECT t.id AS tenancy_id,
                COALESCE(t.property_id, pu.property_id) AS property_id,
                t.unit_id,
                t.landlord_id,
                (SELECT l.id FROM leases l WHERE l.tenancy_id = t.id ORDER BY l.created_at DESC LIMIT 1) AS lease_id
         FROM tenancies t
         LEFT JOIN property_units pu ON pu.id = t.unit_id
         WHERE t.tenant_id = $1
           AND LOWER(COALESCE(t.status::text, '')) IN ('active', 'ready_for_move_in', 'ending', 'notice_period')
         ORDER BY CASE WHEN LOWER(t.status::text) = 'active' THEN 0 ELSE 1 END, t.created_at DESC
         LIMIT 1`,
        [tenantId]
      );
      if (tenRes.rowCount > 0 && tenRes.rows[0].property_id) {
        propertyId = tenRes.rows[0].property_id;
        unitId = unitId || tenRes.rows[0].unit_id || null;
        leaseId = tenRes.rows[0].lease_id || null;
        tenancyId = tenRes.rows[0].tenancy_id || null;
        landlordId = tenRes.rows[0].landlord_id || null;
      } else {
        const lRes = await pool.query(
          `SELECT id, property_id, unit_id, tenancy_id, landlord_id
           FROM leases
           WHERE tenant_id = $1
             AND LOWER(COALESCE(status::text, '')) IN ('active', 'leased', 'signed', 'fully_signed')
           ORDER BY created_at DESC
           LIMIT 1`,
          [tenantId]
        );
        if (lRes.rowCount > 0) {
          propertyId = lRes.rows[0].property_id;
          unitId = unitId || lRes.rows[0].unit_id || null;
          leaseId = lRes.rows[0].id;
          tenancyId = tenancyId || lRes.rows[0].tenancy_id || null;
          landlordId = lRes.rows[0].landlord_id || null;
        } else {
          const aRes = await pool.query(
            `SELECT property_id, unit_id
             FROM property_applications
             WHERE tenant_id = $1
               AND LOWER(COALESCE(status::text, '')) IN ('approved', 'offer_accepted', 'lease_in_progress', 'awaiting_move_in_payment', 'ready_for_move_in', 'active', 'leased')
             ORDER BY created_at DESC
             LIMIT 1`,
            [tenantId]
          );
          if (aRes.rowCount > 0) {
            propertyId = aRes.rows[0].property_id;
            unitId = unitId || aRes.rows[0].unit_id || null;
          }
        }
      }
    }

    if (!propertyId) {
      return res.status(400).json({
        error: 'You do not have an active tenancy yet. Maintenance requests can only be submitted for an active rental.',
      });
    }

    // Verify tenant has a lease, tenancy, or valid approved application for this property
    if (!leaseId && !tenancyId) {
      const tenCheck = await pool.query(
        `SELECT t.id, t.unit_id, t.landlord_id,
                (SELECT l.id FROM leases l WHERE l.tenancy_id = t.id ORDER BY l.created_at DESC LIMIT 1) AS lease_id
         FROM tenancies t
         LEFT JOIN property_units pu ON pu.id = t.unit_id
         WHERE COALESCE(t.property_id, pu.property_id) = $1
           AND t.tenant_id = $2
           AND LOWER(COALESCE(t.status::text, '')) IN ('active', 'ready_for_move_in', 'ending', 'notice_period')
         ORDER BY t.created_at DESC LIMIT 1`,
        [propertyId, tenantId]
      );
      if (tenCheck.rowCount > 0) {
        tenancyId = tenCheck.rows[0].id;
        unitId = unitId || tenCheck.rows[0].unit_id || null;
        leaseId = tenCheck.rows[0].lease_id || null;
        landlordId = tenCheck.rows[0].landlord_id || null;
      }

      const leaseCheck = await pool.query(
        "SELECT id, unit_id, tenancy_id, landlord_id FROM leases WHERE property_id = $1 AND tenant_id = $2 AND status::text IN ('active', 'leased', 'signed', 'fully_signed', 'draft') ORDER BY created_at DESC LIMIT 1",
        [propertyId, tenantId]
      );
      if (leaseCheck.rowCount > 0) {
        leaseId = leaseId || leaseCheck.rows[0].id;
        tenancyId = tenancyId || leaseCheck.rows[0].tenancy_id || null;
        unitId = unitId || leaseCheck.rows[0].unit_id || null;
        landlordId = landlordId || leaseCheck.rows[0].landlord_id || null;
      }

      if (!tenancyId && !leaseId) {
        const appCheck = await pool.query(
          "SELECT id FROM property_applications WHERE property_id = $1 AND tenant_id = $2 AND status::text IN ('approved', 'offer_accepted', 'invoice_sent', 'payment_submitted', 'rent_paid', 'leased')",
          [propertyId, tenantId]
        );
        if (appCheck.rowCount === 0) {
          return res.status(403).json({ error: 'Unauthorized: You do not have an active tenancy or approved application for this property' });
        }
      }
    }

    if (!landlordId) {
      const pRow = await pool.query('SELECT landlord_id FROM properties WHERE id = $1', [propertyId]);
      landlordId = pRow.rows[0]?.landlord_id || null;
    }

    const initialStatus = tenant_handled ? 'resolved' : 'pending';
    const { rows } = await pool.query(
      `INSERT INTO maintenance_requests (
         property_id, unit_id, lease_id, tenancy_id, landlord_id, reported_by, tenant_id,
         title, category, description, priority, urgency, attachments, status,
         tenant_handled, actual_cost, actual_cost_kobo, resolved_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14, $15, $16, $17, CASE WHEN $15 = TRUE THEN NOW() ELSE NULL END)
       RETURNING *`,
      [
        propertyId,
        unitId,
        leaseId,
        tenancyId,
        landlordId,
        tenantId,
        tenantId,
        title,
        category,
        description,
        priority,
        urgency,
        JSON.stringify(rawAttachments),
        initialStatus,
        tenant_handled,
        cost ? parseFloat(cost) : 0,
        cost ? Math.round(parseFloat(cost) * 100) : 0,
      ]
    );

    const createdRequest = rows[0];

    try {
      const propInfo = await pool.query(
        `SELECT p.landlord_id, p.title as property_title, u.first_name, u.last_name, u.email
         FROM properties p
         JOIN users u ON u.id = $1
         WHERE p.id = $2`,
        [tenantId, propertyId]
      );
      if (propInfo.rows.length > 0) {
        const { landlord_id, property_title, first_name, last_name, email } = propInfo.rows[0];
        const tenantName = `${first_name || ''} ${last_name || ''}`.trim() || email || 'Tenant';
        await dispatchNotification({
          userId: landlord_id,
          landlordId: landlord_id,
          type: 'maintenance_new',
          eventType: 'maintenance_new',
          kind: 'action',
          category: 'maintenance',
          title: 'New Maintenance Request',
          body: `${tenantName} submitted a ${priority} maintenance request for "${property_title}": "${title}".`,
          link: '/dashboard/landlord/maintenance',
          referenceType: 'maintenance',
          referenceId: createdRequest.id,
          entityType: 'maintenance',
          entityId: createdRequest.id,
        });

        const mgrs = await pool.query(
          `SELECT manager_user_id, permissions FROM manager_access
           WHERE landlord_id = $1 AND LOWER(status::text) = 'active' AND deleted_at IS NULL AND manager_user_id IS NOT NULL
             AND (property_ids IS NULL OR cardinality(property_ids) = 0 OR $2::uuid = ANY(property_ids))`,
          [landlord_id, propertyId]
        );
        for (const m of mgrs.rows) {
          if (m.permissions && m.permissions.manage_maintenance === false) continue;
          await dispatchNotification({
            userId: m.manager_user_id,
            landlordId: landlord_id,
            type: 'maintenance_new',
            eventType: 'maintenance_new',
            kind: 'action',
            category: 'maintenance',
            title: 'New Maintenance Request',
            body: `${tenantName} submitted a ${priority} maintenance request for "${property_title}": "${title}".`,
            link: '/dashboard/manager/maintenance',
            referenceType: 'maintenance',
            referenceId: createdRequest.id,
            entityType: 'maintenance',
            entityId: createdRequest.id,
          });
        }
      }
    } catch (notifErr) {
      console.warn('Could not insert maintenance notification for landlord:', notifErr.message);
    }

    res.status(201).json(createdRequest);
  } catch (error) {
    console.error('Error creating maintenance request:', error);
    res.status(500).json({ error: 'Server error creating maintenance request' });
  }
};

// @desc    Get all maintenance requests for current user
// @route   GET /api/maintenance
export const getMyRequests = async (req, res) => {
  try {
    const userId = req.user.id;
    const role = req.user.role || req.user.primary_role;

    let query = '';
    let params = [req.scope?.landlordId || userId];

    if (role === 'landlord' || role === 'manager' || role === 'admin') {
      const allowedProps = req.scope?.allowedPropertyIds || null;
      params = [req.scope?.landlordId || userId, allowedProps];
      query = `
        SELECT mr.*, p.title as property_title, pu.unit_name,
               u.first_name || ' ' || u.last_name as tenant_name,
               u.email as tenant_email
        FROM maintenance_requests mr
        JOIN properties p ON mr.property_id = p.id
        LEFT JOIN property_units pu ON mr.unit_id = pu.id
        JOIN users u ON mr.tenant_id = u.id
        WHERE p.landlord_id = $1
          AND ($2::uuid[] IS NULL OR mr.property_id = ANY($2::uuid[]))
        ORDER BY mr.created_at DESC
      `;
    } else {
      query = `
        SELECT mr.*, p.title as property_title, pu.unit_name,
               ld.first_name || ' ' || ld.last_name as landlord_name
        FROM maintenance_requests mr
        JOIN properties p ON mr.property_id = p.id
        LEFT JOIN property_units pu ON mr.unit_id = pu.id
        JOIN users ld ON p.landlord_id = ld.id
        WHERE mr.tenant_id = $1
        ORDER BY mr.created_at DESC
      `;
    }

    const { rows } = await pool.query(query, params);
    res.json(rows);
  } catch (error) {
    console.error('Error fetching maintenance requests:', error);
    res.status(500).json({ error: 'Server error fetching maintenance requests' });
  }
};

// @desc    Update status of a maintenance request (landlord/manager)
// @route   PATCH /api/maintenance/:id
export const updateRequestStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      status,
      notes,
      cost,
      actual_cost,
      actualCostKobo,
      estimatedCostKobo,
      assignedContractor,
      assigned_contractor,
      vendorName,
      vendor_name,
      assignee,
      resolutionNote,
    } = req.body;
    const landlordId = req.scope?.landlordId || req.user.id;
    const rawCost = cost !== undefined && cost !== null && cost !== '' ? cost : actual_cost;
    const resolvedContractor = assignedContractor || assigned_contractor || vendorName || vendor_name || assignee || null;

    const checkRes = await pool.query(
      `SELECT mr.id, mr.property_id, mr.title, mr.tenant_id, p.title as property_title
       FROM maintenance_requests mr
       JOIN properties p ON mr.property_id = p.id
       WHERE mr.id = $1 AND p.landlord_id = $2`,
      [id, landlordId]
    );

    if (checkRes.rowCount === 0) {
      return res.status(403).json({ error: 'Unauthorized: Maintenance request not found or does not belong to your property' });
    }
    if (req.scope?.allowedPropertyIds && !req.scope.allowedPropertyIds.map(String).includes(String(checkRes.rows[0].property_id))) {
      return res.status(403).json({ error: 'Forbidden: Maintenance ticket is outside your assigned property scope' });
    }

    const statusMap = {
      pending: 'pending',
      open: 'pending',
      acknowledged: 'acknowledged',
      assigned: 'assigned',
      'in progress': 'in_progress',
      in_progress: 'in_progress',
      completed: 'resolved',
      resolved: 'resolved',
      closed: 'closed',
      cancelled: 'cancelled'
    };
    const dbStatus = statusMap[String(status || '').toLowerCase()] || 'pending';

    const parsedCostNaira = rawCost !== undefined && rawCost !== null && rawCost !== ''
      ? parseFloat(rawCost)
      : actualCostKobo !== undefined
        ? Number(actualCostKobo) / 100
        : null;
    const parsedActualKobo = actualCostKobo !== undefined
      ? Number(actualCostKobo)
      : parsedCostNaira !== null
        ? Math.round(parsedCostNaira * 100)
        : null;
    const parsedEstKobo = estimatedCostKobo !== undefined ? Number(estimatedCostKobo) : null;

    const { rows } = await pool.query(
      `UPDATE maintenance_requests 
       SET status = $1::text,
           notes = COALESCE($2, notes),
           actual_cost = COALESCE($3, actual_cost),
           actual_cost_kobo = COALESCE($4, actual_cost_kobo),
           cost_kobo = COALESCE($4, cost_kobo),
           estimated_cost_kobo = COALESCE($5, estimated_cost_kobo),
           assigned_contractor = COALESCE($6, assigned_contractor),
           vendor_name = COALESCE($6, vendor_name),
           resolution_note = COALESCE($7, resolution_note),
           acknowledged_at = CASE WHEN $1::text IN ('acknowledged', 'assigned', 'in_progress', 'resolved', 'closed') THEN COALESCE(acknowledged_at, NOW()) ELSE acknowledged_at END,
           resolved_at = CASE WHEN $1::text IN ('resolved', 'closed') THEN COALESCE(resolved_at, NOW()) ELSE resolved_at END,
           updated_at = NOW()
       WHERE id = $8
       RETURNING *`,
      [dbStatus, notes || resolutionNote || null, parsedCostNaira, parsedActualKobo, parsedEstKobo, resolvedContractor, resolutionNote || null, id]
    );

    if (dbStatus !== 'pending') {
      await resolveNotificationsForEntity(pool, 'maintenance', id);
    }

    try {
      const { title: reqTitle, tenant_id, property_title } = checkRes.rows[0];
      const displayStatus = dbStatus.replace('_', ' ');
      await dispatchNotification({
        userId: tenant_id,
        landlordId,
        type: 'maintenance_update',
        eventType: 'maintenance_update',
        kind: 'update',
        category: 'maintenance',
        title: 'Maintenance Request Update',
        body: `Your maintenance request "${reqTitle}" for "${property_title}" is now marked as ${displayStatus}.`,
        link: '/dashboard/tenant/maintenance',
        referenceType: 'maintenance',
        referenceId: id,
        entityType: 'maintenance',
        entityId: id,
      });
    } catch (notifErr) {
      console.warn('Could not insert maintenance notification for tenant:', notifErr.message);
    }

    res.json(rows[0]);
  } catch (error) {
    console.error('Error updating maintenance request:', error);
    res.status(500).json({ error: 'Server error updating maintenance request' });
  }
};
