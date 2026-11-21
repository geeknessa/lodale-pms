import { useState, useEffect, useCallback, useRef } from "react";
import { notificationService } from "../services/notificationService";
import { safeGetItem } from "../utils/safeStorage";
import { IS_MOCK_MODE } from "../lib/mode";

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

const EMPTY_COUNTS = {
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
  support: 0,
  payments: 0,
  security: 0,
  system: 0,
};

function computeCountsFromList(list) {
  const counts = { ...EMPTY_COUNTS };
  if (!Array.isArray(list)) return counts;
  for (const n of list) {
    if (!n || n.is_read || n.deletedAt) continue;
    counts.total += 1;
    const cat = String(n.category || n.type || "system").toLowerCase();
    if (cat in counts && cat !== "total") {
      counts[cat] += 1;
    } else if (cat.includes("app")) {
      counts.applications += 1;
    } else if (cat.includes("lease") || cat.includes("doc")) {
      counts.leases += 1;
    } else if (cat.includes("maint")) {
      counts.maintenance += 1;
    } else if (cat.includes("chat") || cat.includes("msg")) {
      counts.chat += 1;
    } else if (cat.includes("pay") || cat.includes("rent") || cat.includes("inv") || cat.includes("rec")) {
      counts.receipts += 1;
      counts.payments += 1;
    } else {
      counts.system += 1;
    }
  }
  return counts;
}

export function useNotifications({ pollMs = 3000, onNewNotification } = {}) {
  const { isAuthenticated, user } = readActiveUser();
  const [notifications, setNotifications] = useState([]);
  const [categoryCounts, setCategoryCounts] = useState(EMPTY_COUNTS);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const prevIdsRef = useRef(new Set());
  const initializedRef = useRef(false);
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
      setCategoryCounts(EMPTY_COUNTS);
      return;
    }
    try {
      const feed = await notificationService.getMyNotificationFeed();
      const list = Array.isArray(feed?.notifications) ? feed.notifications : [];
      setNotifications(list);

      const counts = feed?.counts || computeCountsFromList(list);
      setCategoryCounts(counts);

      const prevIds = prevIdsRef.current;
      if (initializedRef.current) {
        const freshList = list.filter((n) => !prevIds.has(n.id) && !n.is_read && !n.deletedAt);
        if (freshList.length > 0) {
          const first = freshList[0];
          const groupedItem =
            freshList.length > 1
              ? { ...first, title: `${freshList.length} new notifications`, message: first.title }
              : first;
          triggerToast(groupedItem);
          if (onNewRef.current) onNewRef.current(groupedItem);
        }
      }
      prevIdsRef.current = new Set(list.map((n) => n.id));
      initializedRef.current = true;
    } catch {
      // silent poll failure
    }
  }, [isAuthenticated, user?.id, triggerToast]);

  const unreadCount = categoryCounts.total || 0;

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = unreadCount > 0 ? `(${unreadCount > 99 ? "99+" : unreadCount}) Lodale` : "Lodale";
    }
  }, [unreadCount]);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setNotifications([]);
      setCategoryCounts(EMPTY_COUNTS);
      prevIdsRef.current = new Set();
      initializedRef.current = false;
      return;
    }
    setLoading(true);
    fetchNotifications().finally(() => setLoading(false));

    let timer = null;
    const startPolling = () => {
      if (timer) clearInterval(timer);
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        timer = setInterval(fetchNotifications, pollMs);
      }
    };
    startPolling();

    const triggerMockJobs = () => {
      if (!IS_MOCK_MODE) return;
      import("../lib/notifications/scheduler")
        .then((m) => m.runDueJobs?.())
        .catch(() => { });
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
      } else {
        triggerMockJobs();
        fetchNotifications();
        startPolling();
      }
    };

    const onFocus = () => {
      triggerMockJobs();
      fetchNotifications();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);

    let channel = null;
    let onStorage = null;
    if (IS_MOCK_MODE) {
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

      onStorage = (e) => {
        if (!e.key || e.key === "lodale_demo_v1") {
          fetchNotifications();
        }
      };
      window.addEventListener("storage", onStorage);
    }

    return () => {
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
      if (onStorage) window.removeEventListener("storage", onStorage);
      if (channel) channel.close();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [isAuthenticated, user?.id, pollMs, fetchNotifications]);

  const markAsRead = useCallback(
    async (id) => {
      try {
        await notificationService.markAsRead(id);
        await fetchNotifications();
      } catch {
        // ignore
      }
    },
    [fetchNotifications]
  );

  const markAllAsRead = useCallback(async () => {
    try {
      await notificationService.markAsRead("all");
      await fetchNotifications();
    } catch {
      // ignore
    }
  }, [fetchNotifications]);

  const deleteNotification = useCallback(
    async (id) => {
      try {
        await notificationService.deleteNotification(id);
        await fetchNotifications();
      } catch {
        // ignore
      }
    },
    [fetchNotifications]
  );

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
