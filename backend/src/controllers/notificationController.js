import { pool } from '../db/db.js';

// @desc    Get all notifications for current user
// @route   GET /api/notifications
// @access  Private
export const getNotifications = async (req, res) => {
  const userId = req.user.id;
  const role = String(req.user.role || req.user.primary_role || '').toLowerCase();
  const actingFor = role === 'manager' && req.headers['x-acting-for'] ? String(req.headers['x-acting-for']).trim() : null;
  try {
    const params = actingFor ? [userId, actingFor] : [userId];
    const notifs = await pool.query(
      `SELECT id, title, body, COALESCE(body, title) AS message,
              type, event_type, kind, category, link,
              is_read, seen_at, resolved_at,
              reference_type, reference_id, entity_type, entity_id, created_at
       FROM notifications
       WHERE user_id = $1 AND deleted_at IS NULL
         ${actingFor ? 'AND (landlord_id IS NULL OR landlord_id::text = $2)' : ''}
       ORDER BY created_at DESC
       LIMIT 100`,
      params
    );
    const counts = {
      total: 0,
      applications: 0,
      leases: 0,
      maintenance: 0,
      chat: 0,
      receipts: 0,
      managers: 0,
      properties: 0,
      users: 0,
      listings: 0,
      reviews: 0,
      profile: 0,
      support: 0,
      payments: 0,
      security: 0,
      system: 0,
    };
    for (const n of notifs.rows) {
      if (n.resolved_at || n.is_read) continue;
      const isAction = n.kind === 'action';
      const isUnread = !n.is_read && !n.seen_at;
      if (!isAction && !isUnread) continue;
      counts.total += 1;
      const cat = String(n.category || '').toLowerCase();
      const t = String(n.type || n.event_type || '').toLowerCase();
      if (t === 'review_window_open' || cat === 'profile') {
        counts.profile += 1;
      } else if (cat === 'finance' || cat === 'payments' || cat === 'receipts') {
        counts.receipts += 1;
        counts.payments += 1;
      } else if (cat === 'documents' || cat === 'leases') {
        counts.leases += 1;
      } else if (cat && cat in counts && cat !== 'total') {
        counts[cat] += 1;
      } else {
        if (t.includes('app') || t.includes('offer')) counts.applications += 1;
        else if (t.includes('lease') || t.includes('doc')) counts.leases += 1;
        else if (t.includes('maint')) counts.maintenance += 1;
        else if (t.includes('chat') || t.includes('msg')) counts.chat += 1;
        else if (t.includes('pay') || t.includes('rent') || t.includes('inv') || t.includes('rec')) {
          counts.receipts += 1;
          counts.payments += 1;
        } else counts.system += 1;
      }
    }
    res.json({ success: true, notifications: notifs.rows, counts });
  } catch (error) {
    console.error('Get notifications error:', error);
    res.status(500).json({ success: false, message: 'Server error fetching notifications' });
  }
};

// @desc    Mark notification(s) as read
// @route   PATCH /api/notifications/:id/read
// @access  Private
export const markAsRead = async (req, res) => {
  const userId = req.user.id;
  const { id } = req.params; // if id === 'all', mark all as read
  const role = String(req.user.role || req.user.primary_role || '').toLowerCase();
  const actingFor = role === 'manager' && req.headers['x-acting-for'] ? String(req.headers['x-acting-for']).trim() : null;

  try {
    if (id === 'all') {
      const params = actingFor ? [userId, actingFor] : [userId];
      await pool.query(
        `UPDATE notifications
         SET is_read = TRUE,
             read_at = COALESCE(read_at, NOW()),
             seen_at = COALESCE(seen_at, NOW()),
             resolved_at = COALESCE(resolved_at, NOW())
         WHERE user_id = $1
           AND deleted_at IS NULL
           AND (is_read = FALSE OR resolved_at IS NULL)
           ${actingFor ? 'AND (landlord_id IS NULL OR landlord_id::text = $2)' : ''}`,
        params
      );
    } else {
      await pool.query(
        `UPDATE notifications
         SET is_read = TRUE,
             read_at = COALESCE(read_at, NOW()),
             seen_at = COALESCE(seen_at, NOW()),
             resolved_at = COALESCE(resolved_at, NOW())
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
        [id, userId]
      );
    }
    res.json({ success: true, message: 'Marked as read' });
  } catch (error) {
    console.error('Mark notification read error:', error);
    res.status(500).json({ success: false, message: 'Server error marking notification as read' });
  }
};

// @desc    Create a new notification (internal/admin or for specific system triggers)
// @route   POST /api/notifications
// @access  Private
export const createNotification = async (req, res) => {
  const targetUserId = req.body.userId || req.user.id;
  const { title, message, type } = req.body;

  if (targetUserId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Forbidden: You can only create notifications for yourself' });
  }

  if (!title || !message || !type) {
    return res.status(400).json({ success: false, message: 'Missing required fields' });
  }

  try {
    const newNotif = await pool.query(
      `INSERT INTO notifications (user_id, title, message, type)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [targetUserId, title, message, type]
    );
    res.status(201).json({ success: true, notification: newNotif.rows[0] });
  } catch (error) {
    console.error('Create notification error:', error);
    res.status(500).json({ success: false, message: 'Server error creating notification' });
  }
};

// @desc    Delete notification(s)
// @route   DELETE /api/notifications/:id
// @access  Private
export const deleteNotification = async (req, res) => {
  const userId = req.user.id;
  const { id } = req.params;

  try {
    if (id === 'all') {
      await pool.query(
        `DELETE FROM notifications WHERE user_id = $1`,
        [userId]
      );
    } else {
      await pool.query(
        `DELETE FROM notifications WHERE id = $1 AND user_id = $2`,
        [id, userId]
      );
    }
    res.json({ success: true, message: 'Notification(s) deleted successfully' });
  } catch (error) {
    console.error('Delete notification error:', error);
    res.status(500).json({ success: false, message: 'Server error deleting notification' });
  }
};
