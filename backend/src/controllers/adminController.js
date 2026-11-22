import { AdminModel } from '../models/adminModel.js';
import { PropertyModel } from '../models/propertyModel.js';
import { UserModel } from '../models/userModel.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { pool } from '../db/db.js';
import { invalidateUserStatusCache } from '../middlewares/authMiddleware.js';

export const adminController = {
  getPendingProperties: asyncHandler(async (req, res) => {
    const properties = await AdminModel.getAllProperties();

    const formatted = properties.map(p => {
      const amenities = Array.isArray(p.fetched_amenities) && p.fetched_amenities.length > 0 && p.fetched_amenities[0] !== null ? p.fetched_amenities : [];
      const blocks = Array.isArray(p.fetched_blocks) && p.fetched_blocks.length > 0 && p.fetched_blocks[0] !== null ? p.fetched_blocks : [];
      const units = Array.isArray(p.fetched_units) && p.fetched_units.length > 0 && p.fetched_units[0] !== null ? p.fetched_units : [];

      let statusLabel = 'Pending Approval';
      const s = (p.status || '').toString().toLowerCase();
      if (s === 'active_vacant' || s === 'approved' || s === 'live' || s === 'active' || s === 'occupied' || s === 'active_occupied') {
        statusLabel = 'Live';
      } else if (s === 'inactive' || s === 'rejected') {
        statusLabel = 'Rejected';
      } else if (s === 'pending_review' || s === 'pending' || s === 'draft' || !p.status) {
        statusLabel = p.queue_status === 'under_review' ? 'Info Requested' : 'Pending Approval';
      }

      const locParts = [p.address_line1, p.city, p.state].filter(Boolean);
      const computedLocation = locParts.length > 0 ? locParts.join(', ') : (p.city || p.state || 'Abuja');
      const landlordName = `${p.landlord_first_name || ''} ${p.landlord_last_name || ''}`.trim() || p.landlord_email || 'Landlord';
      let parsedImages = [];
      if (Array.isArray(p.images)) {
        parsedImages = p.images;
      } else if (typeof p.images === 'string' && p.images.trim()) {
        try {
          const parsed = JSON.parse(p.images);
          parsedImages = Array.isArray(parsed) ? parsed : [];
        } catch {
          parsedImages = [];
        }
      }

      return {
        id: p.id,
        title: p.title,
        rent_amount: p.rent_amount || p.rent || 0,
        rent_period: p.rent_period || 'per annum',
        price: `₦${Number(p.rent_amount || p.rent || 0).toLocaleString()}${String(p.rent_period || '').toLowerCase().includes('month') ? '/mo' : '/yr'}`,
        type: p.property_type,
        address_line1: p.address_line1,
        city: p.city,
        state: p.state,
        location: computedLocation,
        bedrooms: Number(p.bedrooms) || 1,
        bathrooms: Number(p.bathrooms) || 1,
        beds: Number(p.bedrooms) || 1,
        baths: Number(p.bathrooms) || 1,
        status: statusLabel,
        rawStatus: p.status,
        submittedAt: p.created_at,
        created_at: p.created_at,
        landlord_id: p.landlord_id,
        landlord_name: landlordName,
        landlord_email: p.landlord_email,
        landlord_phone: p.landlord_phone,
        landlord: {
          id: p.landlord_id,
          name: landlordName,
          email: p.landlord_email,
          phone: p.landlord_phone,
        },
        description: p.description,
        amenities,
        blocks,
        units,
        adminNotes: p.admin_notes,
        ownershipDoc: p.ownership_doc,
        ownershipDocUrl: p.ownership_doc_url,
        ownershipDocType: p.ownership_doc_type,
        ownership_doc: p.ownership_doc,
        ownership_doc_url: p.ownership_doc_url,
        ownership_doc_type: p.ownership_doc_type,
        coverImage: p.cover_image,
        cover_image: p.cover_image,
        images: parsedImages,
        latitude: p.latitude,
        longitude: p.longitude,
        approvalType: p.approval_type || (statusLabel === 'Live' ? 'manual' : null),
        approval_type: p.approval_type || (statusLabel === 'Live' ? 'manual' : null),
        verificationScore: p.verification_score,
        verification_score: p.verification_score,
        riskLevel: p.risk_level,
        risk_level: p.risk_level,
        verificationResults: typeof p.verification_results === 'string' ? (() => { try { return JSON.parse(p.verification_results); } catch(e) { return p.verification_results; } })() : p.verification_results,
        verification_results: p.verification_results,
        approvedAt: p.approved_at,
        approved_at: p.approved_at,
      };
    });

    res.json(formatted);
  }),

  reviewProperty: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { action, reason, notes } = req.body;

    let newPropertyStatus = 'pending_review';
    let newQueueStatus = 'queued';
    let rejectionReason = reason || notes || null;
    let manualApprovalType = null;

    if (action === 'approve') {
      newPropertyStatus = 'active_vacant';
      newQueueStatus = 'approved';
      manualApprovalType = 'manual';
    } else if (action === 'reject') {
      newPropertyStatus = 'rejected';
      newQueueStatus = 'rejected';
    } else if (action === 'request_info') {
      newPropertyStatus = 'pending_review';
      newQueueStatus = 'under_review';
    }

    const property = await AdminModel.updatePropertyStatus(id, newPropertyStatus, manualApprovalType);
    if (!property) {
      return res.status(404).json({ error: 'Property listing not found.' });
    }

    await AdminModel.updateQueueStatus(property.id, newQueueStatus, rejectionReason);

    // Notify the landlord about admin listing review decision
    try {
      if (property.landlord_id) {
        let notifTitle = 'Listing Status Update';
        let notifMessage = `Your property listing "${property.title}" status has been updated.`;
        let notifType = 'property';

        if (action === 'approve') {
          notifTitle = 'Listing Approved & Live!';
          notifMessage = `Congratulations! Your property listing "${property.title}" has been reviewed and approved by admin. It is now active and visible on the marketplace.`;
          notifType = 'success';
        } else if (action === 'reject') {
          notifTitle = 'Listing Not Approved';
          notifMessage = `Your property listing "${property.title}" was not approved.${reason ? ` Reason: ${reason}` : ''}`;
          notifType = 'warning';
        } else if (action === 'request_info') {
          notifTitle = 'Additional Information Requested';
          notifMessage = `Admin has requested more details regarding your listing "${property.title}".${notes ? ` Notes: ${notes}` : ''}`;
          notifType = 'info';
        }

        await pool.query(
          `INSERT INTO notifications (user_id, title, message, type)
           VALUES ($1, $2, $3, $4)`,
          [property.landlord_id, notifTitle, notifMessage, notifType]
        );
      }
    } catch (notifErr) {
      console.warn('Failed to notify landlord of admin review decision:', notifErr.message);
    }

    res.json({
      property,
      action,
      status: newPropertyStatus,
      queue_status: newQueueStatus,
      approval_type: property.approval_type,
      message: action === 'approve'
        ? `Property "${property.title}" approved and is now active & live!`
        : (action === 'reject'
          ? `Property "${property.title}" rejected.`
          : `Information requested for "${property.title}".`)
    });
  }),

  getUsers: asyncHandler(async (req, res) => {
    const users = await AdminModel.getAllUsers();

    const formatted = users.map(u => {
      const rawRole = (u.primary_role || 'tenant').toString().toLowerCase();
      const role = rawRole.includes('admin') ? 'Admin' : (rawRole.includes('landlord') ? 'Landlord' : 'Tenant');
      const isSuspended = (u.account_status || 'active').toString().toLowerCase() === 'suspended';
      return {
        id: u.id,
        name: `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email,
        email: u.email,
        phone: u.phone_number || '',
        role,
        status: isSuspended ? 'Suspended' : 'Active',
        joinedDate: u.created_at ? new Date(u.created_at).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
        listingsCount: u.listings_count ?? (role === 'Landlord' ? 1 : 0),
        verifications: [
          u.id_verification_status === 'verified' ? 'ID Verified' : 'ID Pending',
          'Email Verified'
        ]
      };
    });

    res.json(formatted);
  }),

  updateUserStatus: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { status, reason } = req.body;

    const normalizedStatus = (status || '').toLowerCase();
    const validStatuses = ['active', 'suspended', 'deactivated', 'archived', 'deleted_by_user'];
    if (!validStatuses.includes(normalizedStatus)) {
      return res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
    }

    let updatedUser = null;
    if (normalizedStatus === 'deactivated' || normalizedStatus === 'deleted_by_user') {
      updatedUser = await UserModel.softDeleteUser(id, reason || 'Deactivated by Admin');
    } else {
      updatedUser = await UserModel.updateUserStatus(id, normalizedStatus);
    }

    if (!updatedUser) {
      return res.status(404).json({ error: 'User not found.' });
    }

    invalidateUserStatusCache(id);

    // Notify the user about their account status change
    try {
      await pool.query(
        `INSERT INTO notifications (user_id, title, message, type)
         VALUES ($1, $2, $3, $4)`,
        [
          updatedUser.id,
          'Account Status Update',
          `Your account status has been changed to "${normalizedStatus}".${reason ? ` Reason: ${reason}` : ''}`,
          normalizedStatus === 'active' ? 'success' : 'warning'
        ]
      );
    } catch (notifErr) {
      console.warn('Failed to notify user of status change:', notifErr.message);
    }

    res.json({
      message: `User ${updatedUser.first_name || updatedUser.email} account status updated to ${normalizedStatus}.`,
      user: updatedUser
    });
  }),

  getRecycleBin: asyncHandler(async (req, res) => {
    const data = await AdminModel.getDeletedItems();
    res.json(data);
  }),

  restoreRecycleBinItem: asyncHandler(async (req, res) => {
    const { itemType, itemId, restorationFee, isFeePaidManually } = req.body;

    if (!itemType || !itemId) {
      return res.status(400).json({ error: 'itemType and itemId are required.' });
    }

    const feeNum = Number(restorationFee) || 0;
    const isPaid = Boolean(isFeePaidManually);

    if (itemType === 'user') {
      const restoredUser = await UserModel.restoreUser(itemId, { feeAmount: feeNum, isFeePaid: isPaid });
      if (!restoredUser) {
        return res.status(404).json({ error: 'User account not found.' });
      }
      invalidateUserStatusCache(itemId);
      return res.json({
        success: true,
        message: `Account for ${restoredUser.first_name || restoredUser.email} successfully restored ${feeNum > 0 ? (isPaid ? 'with settled fee' : 'pending online fee payment') : 'without fee'}.`,
        user: restoredUser
      });
    } else if (itemType === 'property') {
      const restoredProp = await PropertyModel.restoreProperty(itemId, { feeAmount: feeNum, isFeePaid: isPaid });
      if (!restoredProp) {
        return res.status(404).json({ error: 'Property listing not found.' });
      }
      return res.json({
        success: true,
        message: `Property "${restoredProp.title}" successfully restored ${feeNum > 0 ? (isPaid ? 'with settled fee' : 'pending fee payment') : 'to live listing'}.`,
        property: restoredProp
      });
    }

    res.status(400).json({ error: 'Invalid itemType. Must be "user" or "property".' });
  }),

  deleteUser: asyncHandler(async (req, res) => {
    const { id } = req.params;

    const deletedUser = await AdminModel.deleteUser(id);
    if (!deletedUser) {
      return res.status(404).json({ error: 'User not found or already deleted.' });
    }

    invalidateUserStatusCache(id);

    res.json({
      message: `User ${deletedUser.first_name || deletedUser.email} moved to archive / deleted successfully.`,
      user: deletedUser
    });
  })
};

