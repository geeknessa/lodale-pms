import { pool } from '../db/db.js';
import { dispatchNotification, resolveNotificationsForEntity } from '../services/notificationDispatcher.js';

// @desc    Create a maintenance request (tenant only)
// @route   POST /api/maintenance
export const createRequest = async (req, res) => {
  try {
    const propertyId = req.body.propertyId || req.body.property_id;
    const unitId = req.body.unitId || req.body.unit_id || null;
    const title = req.body.title || req.body.issue_title || 'Maintenance Request';
    const category = req.body.category || 'General';
    const description = req.body.description;
    const priority = req.body.priority || 'medium';
    const tenant_handled = req.body.tenant_handled || false;
    const cost = req.body.cost;
    const tenantId = req.user.id;

    // Verify tenant has a lease or valid tenancy for this property
    const leaseCheck = await pool.query(
      "SELECT id FROM leases WHERE property_id = $1 AND tenant_id = $2 AND status::text IN ('active', 'leased', 'signed', 'fully_signed', 'draft')",
      [propertyId, tenantId]
    );

    const leaseId = leaseCheck.rowCount > 0 ? leaseCheck.rows[0].id : null;

    if (leaseCheck.rowCount === 0) {
      const appCheck = await pool.query(
        "SELECT id FROM property_applications WHERE property_id = $1 AND tenant_id = $2 AND status::text IN ('approved', 'offer_accepted', 'invoice_sent', 'payment_submitted', 'rent_paid', 'leased')",
        [propertyId, tenantId]
      );
      if (appCheck.rowCount === 0) {
        return res.status(403).json({ error: 'Unauthorized: You do not have an active tenancy or approved application for this property' });
      }
    }

    const initialStatus = tenant_handled ? 'resolved' : 'pending';
    const { rows } = await pool.query(
      `INSERT INTO maintenance_requests (
         property_id, unit_id, lease_id, reported_by, tenant_id, title, category, description,
         priority, status, tenant_handled, actual_cost, actual_cost_kobo, resolved_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, CASE WHEN $11 = TRUE THEN NOW() ELSE NULL END)
       RETURNING *`,
      [
        propertyId,
        unitId,
        leaseId,
        tenantId,
        tenantId,
        title,
        category,
        description,
        priority,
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
        SELECT mr.*, p.title as property_title, 
               u.first_name || ' ' || u.last_name as tenant_name,
               u.email as tenant_email
        FROM maintenance_requests mr
        JOIN properties p ON mr.property_id = p.id
        JOIN users u ON mr.tenant_id = u.id
        WHERE p.landlord_id = $1
          AND ($2::uuid[] IS NULL OR mr.property_id = ANY($2::uuid[]))
        ORDER BY mr.created_at DESC
      `;
    } else {
      query = `
        SELECT mr.*, p.title as property_title,
               ld.first_name || ' ' || ld.last_name as landlord_name
        FROM maintenance_requests mr
        JOIN properties p ON mr.property_id = p.id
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
    const { status, notes, cost, actualCostKobo, estimatedCostKobo, assignedContractor, resolutionNote } = req.body;
    const landlordId = req.scope?.landlordId || req.user.id;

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

    const parsedCostNaira = cost !== undefined && cost !== null && cost !== ''
      ? parseFloat(cost)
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
           estimated_cost_kobo = COALESCE($5, estimated_cost_kobo),
           assigned_contractor = COALESCE($6, assigned_contractor),
           resolution_note = COALESCE($7, resolution_note),
           resolved_at = CASE WHEN $1::text IN ('resolved', 'closed') THEN COALESCE(resolved_at, NOW()) ELSE resolved_at END,
           updated_at = NOW()
       WHERE id = $8
       RETURNING *`,
      [dbStatus, notes || resolutionNote || null, parsedCostNaira, parsedActualKobo, parsedEstKobo, assignedContractor || null, resolutionNote || null, id]
    );

    if (['resolved', 'closed'].includes(dbStatus)) {
      await resolveNotificationsForEntity(pool, 'maintenance', id);
    }

    try {
      const { title: reqTitle, tenant_id, property_title } = checkRes.rows[0];
      const displayStatus = dbStatus.replace('_', ' ');
      await dispatchNotification({
        userId: tenant_id,
        type: 'maintenance_update',
        eventType: 'maintenance_update',
        kind: dbStatus === 'resolved' ? 'action' : 'update',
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
