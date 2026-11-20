import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { notificationService } from "../services/notificationService";
import { safeGetItem } from "../utils/safeStorage";
import { DEMO_STORE_KEY } from "../lib/demoStore";

function readActiveUser() {
  try {
    const token = safeGetItem("session", "lodale_token") || safeGetItem("local", "lodale_token");
    const raw = safeGetItem("session", "lodale_user") || safeGetItem("local", "lodale_user");
    const user = raw ? JSON.parse(raw) : null;
    return { isAuthenticated: Boolean(token && user?.id), user };
  } catch {
    return { isAuthenticated: false, user: null };
  }
}

function computeCategoryCounts(list) {
  const counts = {
    total: 0,
    applications: 0,
    maintenance: 0,
    chat: 0,
    receipts: 0,
    leases: 0,
    system: 0,
  };
  for (const n of list || []) {
    if (n.is_read) continue;
    counts.total += 1;
    const cat = String(n.category || n.type || "system").toLowerCase();
    if (cat.includes("application") || cat.includes("viewing") || cat.includes("guarantor") || cat.includes("offer")) {
      counts.applications += 1;
    } else if (cat.includes("maintenance")) {
      counts.maintenance += 1;
    } else if (cat.includes("chat") || cat.includes("message")) {
      counts.chat += 1;
    } else if (cat.includes("receipt") || cat.includes("invoice") || cat.includes("payment") || cat.includes("rent")) {
      counts.receipts += 1;
    } else if (cat.includes("lease") || cat.includes("tenancy")) {
      counts.leases += 1;
    } else {
      counts.system += 1;
    }
  }
  return counts;
}

export function useNotifications({ pollMs = 3000, onNewNotification } = {}) {
  const { isAuthenticated, user } = readActiveUser();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const prevIdsRef = useRef(new Set());
  const toastTimerRef = useRef(null);
  const onNewRef = useRef(onNewNotification);
  onNewRef.current = onNewNotification;

  const triggerToast = useCallback((item) => {
    if (!item) return;
    setToast(item);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 5000);
  }, []);

  const fetchNotifications = useCallback(async () => {
    if (!isAuthenticated || !user?.id) {
      setNotifications([]);
      return;
    }
    try {
      const res = await notificationService.getMyNotifications();
      const list = Array.isArray(res?.notifications)
        ? res.notifications
        : Array.isArray(res)
        ? res
        : [];
      setNotifications(list);

      const prevIds = prevIdsRef.current;
      if (prevIds.size > 0) {
        const fresh = list.find((n) => !prevIds.has(n.id) && !n.is_read);
        if (fresh) {
          triggerToast(fresh);
          if (onNewRef.current) onNewRef.current(fresh);
        }
      }
      prevIdsRef.current = new Set(list.map((n) => n.id));
    } catch {
      // silent poll failure
    }
  }, [isAuthenticated, user?.id, triggerToast]);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setNotifications([]);
      prevIdsRef.current = new Set();
      return;
    }
    setLoading(true);
    fetchNotifications().finally(() => setLoading(false));

    const timer = setInterval(fetchNotifications, pollMs);

    let channel = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel("lodale_demo_sync");
        channel.onmessage = () => {
          fetchNotifications();
        };
      } catch {
        // ignore
      }
    }

    const onStorage = (e) => {
      if (!e.key || e.key === DEMO_STORE_KEY) {
        fetchNotifications();
      }
    };
    window.addEventListener("storage", onStorage);

    return () => {
      clearInterval(timer);
      window.removeEventListener("storage", onStorage);
      if (channel) channel.close();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [isAuthenticated, user?.id, pollMs, fetchNotifications]);

  const markAsRead = useCallback(async (id) => {
    try {
      await notificationService.markAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
    } catch {
      // ignore
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    try {
      await notificationService.markAsRead("all");
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {
      // ignore
    }
  }, []);

  const deleteNotification = useCallback(async (id) => {
    try {
      await notificationService.deleteNotification(id);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    } catch {
      // ignore
    }
  }, []);

  const categoryCounts = useMemo(() => computeCategoryCounts(notifications), [notifications]);
  const unreadCount = categoryCounts.total;

  return {
    notifications,
    unreadCount,
    categoryCounts,
    loading,
    toast,
    dismissToast: () => setToast(null),
    markAsRead,
    markAllAsRead,
    deleteNotification,
    refresh: fetchNotifications,
  };
}
