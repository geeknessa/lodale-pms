import { apiClient } from '../lib/apiClient';

function emitNotificationsChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('lodale:notifications-changed'));
  }
}

export const notificationService = {
  /**
   * Get notifications for the authenticated user
   */
  async getMyNotificationFeed() {
    try {
      const data = await apiClient('/notifications');
      if (Array.isArray(data)) {
        return { notifications: data, counts: null };
      }
      return {
        notifications: Array.isArray(data?.notifications) ? data.notifications : [],
        counts: data?.counts || null,
      };
    } catch (err) {
      console.warn('[notificationService.getMyNotificationFeed error]:', err.message);
      return { notifications: [], counts: null };
    }
  },

  async getMyNotifications() {
    const res = await this.getMyNotificationFeed();
    return res.notifications;
  },

  /**
   * Mark a notification as read
   */
  async markAsRead(notificationId) {
    try {
      const data = await apiClient(`/notifications/${notificationId}/read`, {
        method: 'PATCH'
      });
      emitNotificationsChanged();
      return data;
    } catch (err) {
      console.warn('[notificationService.markAsRead error]:', err.message);
      throw err;
    }
  },

  /**
   * Mark all notifications as read
   */
  async markAllAsRead() {
    return this.markAsRead('all');
  },

  /**
   * Mark all notifications for a specific entity (e.g. maintenance ticket) as read/resolved for current user
   */
  async markEntityRead(entityType, entityId) {
    if (!entityType || !entityId) return null;
    try {
      const data = await apiClient('/notifications/entity-read', {
        method: 'POST',
        body: { entityType: String(entityType), entityId: String(entityId) },
      });
      emitNotificationsChanged();
      return data;
    } catch (err) {
      console.warn('[notificationService.markEntityRead error]:', err.message);
      return null;
    }
  },

  /**
   * Delete a notification or all notifications ('all')
   */
  async deleteNotification(notificationId) {
    try {
      const data = await apiClient(`/notifications/${notificationId}`, {
        method: 'DELETE'
      });
      emitNotificationsChanged();
      return data;
    } catch (err) {
      console.warn('[notificationService.deleteNotification error]:', err.message);
      throw err;
    }
  },

  /**
   * Clear all notifications
   */
  async clearAll() {
    return this.deleteNotification('all');
  },

  /**
   * Create a new notification manually
   */
  async createNotification(notificationData) {
    try {
      const data = await apiClient('/notifications', {
        method: 'POST',
        body: notificationData
      });
      return data;
    } catch (err) {
      console.warn('[notificationService.createNotification error]:', err.message);
      throw err;
    }
  }
};
