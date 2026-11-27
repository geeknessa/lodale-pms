import { useState, useEffect, useCallback, useRef } from "react";
import { notificationService } from "../services/notificationService";
import { safeGetItem } from "../utils/safeStorage";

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
  profile: 0,
  support: 0,
  payments: 0,
  security: 0,
  system: 0,
};

function computeCountsFromList(list) {
  const counts = { ...EMPTY_COUNTS };
  if (!Array.isArray(list)) return counts;
  for (const n of list) {
    if (!n || n.deletedAt || n.resolved_at || n.is_read) continue;
    const isAction = n.kind === "action";
    const isUnseen = !n.is_read && !n.seen_at;
    if (!isAction && !isUnseen) continue;
    counts.total += 1;
    const cat = String(n.category || "").toLowerCase();
    const t = String(n.type || n.event_type || "system").toLowerCase();
    if (t === "review_window_open" || cat === "profile") {
      counts.profile += 1;
    } else if (cat === "finance" || cat === "payments" || cat === "receipts") {
      counts.receipts += 1;
      counts.payments += 1;
    } else if (cat === "documents" || cat === "leases") {
      counts.leases += 1;
    } else if (cat && cat in counts && cat !== "total") {
      counts[cat] += 1;
    } else {
      if (t.includes("app") || t.includes("offer")) counts.applications += 1;
      else if (t.includes("lease") || t.includes("doc")) counts.leases += 1;
      else if (t.includes("maint")) counts.maintenance += 1;
      else if (t.includes("chat") || t.includes("msg")) counts.chat += 1;
      else if (t.includes("pay") || t.includes("rent") || t.includes("inv") || t.includes("rec")) {
        counts.receipts += 1;
        counts.payments += 1;
      } else {
        counts.system += 1;
      }
    }
  }
  return counts;
}

export function useNotifications({ pollMs = 15000, onNewNotification } = {}) {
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

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
      } else {
        fetchNotifications();
        startPolling();
      }
    };

    const onFocus = () => {
      fetchNotifications();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    window.addEventListener("lodale:acting-for-changed", onFocus);
    window.addEventListener("lodale:notifications-changed", onFocus);

    return () => {
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("lodale:acting-for-changed", onFocus);
      window.removeEventListener("lodale:notifications-changed", onFocus);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [isAuthenticated, user?.id, pollMs, fetchNotifications]);

  const markAsRead = useCallback(
    async (id) => {
      const nowIso = new Date().toISOString();
      setNotifications((prev) => {
        const next = prev.map((n) =>
          String(n.id) === String(id)
            ? { ...n, is_read: true, seen_at: n.seen_at || nowIso, resolved_at: n.resolved_at || nowIso }
            : n
        );
        setCategoryCounts(computeCountsFromList(next));
        return next;
      });
      try {
        await notificationService.markAsRead(id);
        await fetchNotifications();
      } catch {
        await fetchNotifications();
      }
    },
    [fetchNotifications]
  );

  const markAllAsRead = useCallback(async () => {
    const nowIso = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((n) => ({
        ...n,
        is_read: true,
        seen_at: n.seen_at || nowIso,
        resolved_at: n.resolved_at || nowIso,
      }))
    );
    setCategoryCounts(EMPTY_COUNTS);
    try {
      await notificationService.markAsRead("all");
      await fetchNotifications();
    } catch {
      await fetchNotifications();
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
