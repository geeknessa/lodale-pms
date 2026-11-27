import { pool } from '../db/db.js';
import { UserModel } from './userModel.js';

export const AdminModel = {
  async getPendingProperties() {
    const res = await pool.query(`
      SELECT p.*,
             u.first_name AS landlord_first_name,
             u.last_name AS landlord_last_name,
             u.email AS landlord_email,
             u.phone_number AS landlord_phone,
             u.id_verification_status AS landlord_id_status,
             q.queue_status,
             q.rejection_reason AS admin_notes,
             q.submitted_at,
             (SELECT ls.reasons FROM listing_screenings ls WHERE ls.property_id = p.id ORDER BY ls.created_at DESC LIMIT 1) AS screening_reasons,
             COALESCE((SELECT json_agg(a.amenity) FROM property_amenities a WHERE a.property_id = p.id), '[]'::json) as fetched_amenities,
             COALESCE((SELECT json_agg(b.* ORDER BY b.created_at ASC) FROM property_blocks b WHERE b.property_id = p.id), '[]'::json) as fetched_blocks,
             COALESCE((SELECT json_agg(pu.* ORDER BY pu.unit_name ASC) FROM property_units pu WHERE pu.property_id = p.id), '[]'::json) as fetched_units
      FROM properties p
      LEFT JOIN users u ON p.landlord_id = u.id
      LEFT JOIN (
        SELECT DISTINCT ON (property_id) property_id, queue_status, rejection_reason, submitted_at
        FROM listing_approval_queue
        ORDER BY property_id, submitted_at DESC
      ) q ON p.id = q.property_id
      WHERE (p.is_deleted IS FALSE OR p.is_deleted IS NULL)
        AND p.deleted_at IS NULL
        AND LOWER(COALESCE(p.status::text, '')) IN ('pending_review', 'in_review', 'pending', 'draft', 'changes_requested')
      ORDER BY p.created_at ASC
    `);
    return res.rows;
  },

  async getAllProperties() {
    const res = await pool.query(`
      SELECT p.*,
             u.first_name AS landlord_first_name,
             u.last_name AS landlord_last_name,
             u.email AS landlord_email,
             u.phone_number AS landlord_phone,
             u.id_verification_status AS landlord_id_status,
             q.queue_status,
             q.rejection_reason AS admin_notes,
             q.submitted_at,
             (SELECT ls.reasons FROM listing_screenings ls WHERE ls.property_id = p.id ORDER BY ls.created_at DESC LIMIT 1) AS screening_reasons,
             COALESCE((SELECT json_agg(a.amenity) FROM property_amenities a WHERE a.property_id = p.id), '[]'::json) as fetched_amenities,
             COALESCE((SELECT json_agg(b.* ORDER BY b.created_at ASC) FROM property_blocks b WHERE b.property_id = p.id), '[]'::json) as fetched_blocks,
             COALESCE((SELECT json_agg(pu.* ORDER BY pu.unit_name ASC) FROM property_units pu WHERE pu.property_id = p.id), '[]'::json) as fetched_units
      FROM properties p
      LEFT JOIN users u ON p.landlord_id = u.id
      LEFT JOIN (
        SELECT DISTINCT ON (property_id) property_id, queue_status, rejection_reason, submitted_at
        FROM listing_approval_queue
        ORDER BY property_id, submitted_at DESC
      ) q ON p.id = q.property_id
      WHERE (p.is_deleted IS FALSE OR p.is_deleted IS NULL)
        AND p.deleted_at IS NULL
      ORDER BY p.created_at DESC
    `);
    return res.rows;
  },

  async updatePropertyStatus(idOrSlug, newStatus, approvalType = null) {
    const isApproved = newStatus === 'active_vacant' || newStatus === 'approved' || newStatus === 'live';
    const res = await pool.query(`
      UPDATE properties
      SET status = $1,
          approval_type = COALESCE($3, approval_type),
          approved_at = CASE WHEN $4::boolean THEN NOW() ELSE approved_at END,
          auto_approve_at = NULL,
          updated_at = NOW()
      WHERE id::text = $2 OR slug = $2
      RETURNING *
    `, [newStatus, idOrSlug, approvalType, isApproved]);
    return res.rows[0] || null;
  },

  async updateQueueStatus(propertyId, newQueueStatus, rejectionReason) {
    const res = await pool.query(`
      UPDATE listing_approval_queue
      SET queue_status = $1, rejection_reason = $2, reviewed_at = NOW()
      WHERE property_id = $3
      RETURNING *
    `, [newQueueStatus, rejectionReason, propertyId]);

    if (res.rowCount === 0) {
      await pool.query(`
        INSERT INTO listing_approval_queue (property_id, queue_status, rejection_reason, reviewed_at)
        VALUES ($1, $2, $3, NOW())
      `, [propertyId, newQueueStatus, rejectionReason]);
    }
  },

  async getAllUsers() {
    const res = await pool.query(`
      SELECT u.id, u.first_name, u.last_name, u.email, u.phone_number, u.primary_role, u.id_verification_status, u.account_status, u.deleted_at, u.deletion_reason, u.restoration_fee_amount, u.restoration_fee_status, u.created_at,
             COUNT(p.id)::int AS listings_count
      FROM users u
      LEFT JOIN properties p ON u.id = p.landlord_id
      WHERE u.account_status IS NULL OR u.account_status NOT IN ('deleted_by_user', 'archived')
      GROUP BY u.id
      ORDER BY u.created_at DESC
    `);
    return res.rows;
  },

  async getDeletedItems() {
    const usersRes = await pool.query(`
      SELECT id, first_name, last_name, email, phone_number, primary_role, account_status, deleted_at, deletion_reason, restoration_fee_amount, restoration_fee_status, created_at
      FROM users
      WHERE account_status IN ('deleted_by_user', 'deactivated', 'suspended', 'pending_restoration_fee', 'archived')
         OR deleted_at IS NOT NULL
      ORDER BY deleted_at DESC NULLS LAST
    `);

    const propsRes = await pool.query(`
      SELECT p.*, u.first_name AS landlord_first_name, u.last_name AS landlord_last_name, u.email AS landlord_email
      FROM properties p
      LEFT JOIN users u ON p.landlord_id = u.id
      WHERE p.is_deleted = TRUE OR p.status::text = 'deleted'
      ORDER BY p.deleted_at DESC NULLS LAST
    `);

    return {
      deletedUsers: usersRes.rows,
      deletedProperties: propsRes.rows
    };
  },

  async deleteUser(id) {
    return await UserModel.deleteUser(id);
  }
};
