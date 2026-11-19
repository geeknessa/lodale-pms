import { useCallback, useEffect, useState } from "react";
import { notificationService } from "../services/notificationService";
import { triggerToast } from "../context/ToastContext";

export function useNotifications({ pollMs = 15000, onNewNotification } = {}) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await notificationService.getMyNotifications();
      const list = Array.isArray(res) ? res : res?.notifications || [];
      setNotifications((prev) => {
        if (prev.length > 0) {
          const prevIds = new Set(prev.map((n) => n.id));
          const fresh = list.filter((n) => !prevIds.has(n.id) && !n.is_read && !n.read);
          if (fresh.length > 0) {
            fresh.forEach((n) => {
              triggerToast(n.message || "New notification received", "info", n.title || "Notification");
            });
            onNewNotification?.(fresh);
          }
        }
        return list;
      });
    } catch {
      // Keep existing notifications on transient poll failure
    } finally {
      setLoading(false);
    }
  }, [onNewNotification]);

  useEffect(() => {
    fetchNotifications();
    const id = setInterval(fetchNotifications, pollMs);
    return () => clearInterval(id);
  }, [fetchNotifications, pollMs]);

  const markAsRead = useCallback(async (notificationId) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, is_read: true, read: true } : n)),
    );
    try {
      await notificationService.markAsRead(notificationId);
    } catch {
      // Ignore transient error
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true, read: true })));
    try {
      await notificationService.markAsRead("all");
    } catch {
      // Ignore transient error
    }
  }, []);

  const unreadCount = notifications.filter((n) => !n.is_read && !n.read).length;

  return {
    notifications,
    unreadCount,
    loading,
    refreshNotifications: fetchNotifications,
    markAsRead,
    markAllAsRead,
  };
}

