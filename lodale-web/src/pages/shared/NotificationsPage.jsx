import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck, Settings, Trash2, ExternalLink } from "lucide-react";
import {
  PageHeader,
  Card,
  CardContent,
  Button,
  Badge,
  Tabs,
  Input,
  EmptyState,
} from "../../components/ui";
import { useNotifications } from "../../hooks/useNotifications";
import { useProfileSync } from "../../hooks/useProfileSync";
import { now } from "../../lib/demoStore/clock";
import { formatRelativeTime } from "../../lib/notifications/renderer";

function isToday(iso) {
  if (!iso) return false;
  const d = new Date(iso);
  const n = new Date(now());
  return (
    d.getFullYear() === n.getFullYear() &&
    d.getMonth() === n.getMonth() &&
    d.getDate() === n.getDate()
  );
}

function getCategory(n) {
  return String(n.category || n.type || "system").toLowerCase();
}

function fallbackRoute(role, n) {
  const base = role === "admin" ? "/admin" : `/dashboard/${role || "tenant"}`;
  const cat = getCategory(n);
  if (cat === "applications") return `${base}/applications`;
  if (cat === "leases") return `${base}/documents`;
  if (cat === "maintenance") return `${base}/maintenance`;
  if (cat === "chat") return `${base}/chat`;
  if (cat === "receipts" || cat === "payments") {
    if (role === "admin") return "/admin/payments";
    return role === "tenant" ? `${base}/receipts` : `${base}/finance/receipts`;
  }
  if (cat === "managers") return `${base}/managers`;
  if (cat === "properties" || cat === "listings") return role === "admin" ? "/admin/listings" : `${base}/properties`;
  return `${base}/home`;
}

const CATEGORY_CHIPS = [
  { id: "all", label: "All" },
  { id: "applications", label: "Applications" },
  { id: "leases", label: "Leases" },
  { id: "receipts", label: "Receipts" },
  { id: "payments", label: "Payments" },
  { id: "maintenance", label: "Maintenance" },
  { id: "chat", label: "Chat" },
  { id: "managers", label: "Managers" },
  { id: "properties", label: "Properties" },
  { id: "security", label: "Security" },
];

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { profile: user } = useProfileSync();
  const role = String(user?.role || user?.primary_role || "tenant").toLowerCase();
  const settingsPath = role === "admin" ? "/admin/settings" : `/dashboard/${role}/settings`;

  const { notifications, unreadCount, markAsRead, markAllAsRead, deleteNotification } = useNotifications();
  const [statusTab, setStatusTab] = useState("all");
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [visibleLimit, setVisibleLimit] = useState(25);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (notifications || []).filter((n) => {
      if (n.deletedAt) return false;
      if (statusTab === "unread" && n.is_read) return false;
      const cat = getCategory(n);
      if (category !== "all" && cat !== category) return false;
      if (q) {
        const hay = `${n.title || ""} ${n.body || n.message || ""} ${cat}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [notifications, statusTab, category, query]);

  const paged = useMemo(() => filtered.slice(0, visibleLimit), [filtered, visibleLimit]);
  const todayItems = useMemo(() => paged.filter((n) => isToday(n.createdAt || n.created_at)), [paged]);
  const earlierItems = useMemo(() => paged.filter((n) => !isToday(n.createdAt || n.created_at)), [paged]);

  const handleOpen = (n) => {
    if (!n.is_read) markAsRead(n.id);
    navigate(n.link || fallbackRoute(role, n));
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkRead = async () => {
    await Promise.all(selectedIds.map((id) => markAsRead(id)));
    setSelectedIds([]);
  };

  const handleBulkDelete = async () => {
    await Promise.all(selectedIds.map((id) => deleteNotification(id)));
    setSelectedIds([]);
  };

  const currentMs = now();

  const renderGroup = (title, items) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)] px-1">
          {title}
        </h2>
        <Card>
          <CardContent className="p-0 divide-y divide-[var(--lodale-border)]">
            {items.map((n) => (
              <div
                key={n.id}
                className={`flex items-start justify-between gap-3 p-4 transition-colors ${
                  n.is_read ? "bg-transparent" : "bg-[var(--lodale-primary-soft)]/25"
                }`}
              >
                <input
                  type="checkbox"
                  checked={selectedIds.includes(n.id)}
                  onChange={() => toggleSelect(n.id)}
                  aria-label={`Select ${n.title || "notification"}`}
                  className="mt-1 h-4 w-4 rounded accent-[var(--lodale-primary)] cursor-pointer shrink-0"
                />
                <button
                  type="button"
                  onClick={() => handleOpen(n)}
                  className="flex-1 text-left cursor-pointer space-y-1 min-w-0"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    {!n.is_read && (
                      <span className="h-2 w-2 rounded-full bg-[var(--lodale-primary)] shrink-0" />
                    )}
                    <span className="text-sm font-semibold text-[var(--lodale-ink)]">
                      {n.title || "Notification"}
                    </span>
                    <Badge variant="neutral">{getCategory(n)}</Badge>
                    {n.priority === "urgent" && <Badge variant="danger">Urgent</Badge>}
                    <span className="text-xs text-[var(--lodale-ink-muted)]">
                      {formatRelativeTime(n.createdAt || n.created_at, currentMs)}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--lodale-ink-muted)]">{n.body || n.message}</p>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button variant="ghost" size="sm" onClick={() => handleOpen(n)} aria-label="Open notification">
                    <ExternalLink className="w-4 h-4" />
                  </Button>
                  {!n.is_read && (
                    <Button variant="outline" size="sm" onClick={() => markAsRead(n.id)}>
                      Mark read
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => deleteNotification(n.id)} aria-label="Delete notification">
                    <Trash2 className="w-4 h-4 text-[var(--lodale-ink-muted)]" />
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        subtitle="Stay updated on applications, viewings, leases, payments, and maintenance."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => navigate(settingsPath)}>
              <Settings className="w-4 h-4 mr-1.5" />
              Preferences
            </Button>
            {unreadCount > 0 && (
              <Button variant="outline" size="sm" onClick={markAllAsRead}>
                <CheckCheck className="w-4 h-4 mr-1.5" />
                Mark all read ({unreadCount})
              </Button>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={statusTab}
          onChange={setStatusTab}
          tabs={[
            { id: "all", label: `All (${notifications.length})` },
            { id: "unread", label: `Unread (${unreadCount})` },
          ]}
        />
        <div className="w-full sm:w-64">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notifications..."
            aria-label="Search notifications"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {CATEGORY_CHIPS.map((c) => {
          const active = category === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? "border-[var(--lodale-primary)] bg-[var(--lodale-primary)] text-white"
                  : "border-[var(--lodale-border)] bg-[var(--lodale-surface)] text-[var(--lodale-ink-muted)] hover:text-[var(--lodale-ink)]"
              }`}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      {selectedIds.length > 0 && (
        <div className="flex items-center justify-between rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] px-4 py-2.5">
          <span className="text-xs font-semibold text-[var(--lodale-ink)]">{selectedIds.length} selected</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={handleBulkRead}>
              Mark read
            </Button>
            <Button size="sm" variant="danger" onClick={handleBulkDelete}>
              Delete
            </Button>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="You're all caught up"
          text="New notifications for your properties and account will appear here."
        />
      ) : (
        <div className="space-y-6">
          {renderGroup("Today", todayItems)}
          {renderGroup("Earlier", earlierItems)}
          {filtered.length > visibleLimit && (
            <div className="flex justify-center">
              <Button variant="outline" onClick={() => setVisibleLimit((v) => v + 25)}>
                Load more ({filtered.length - visibleLimit} remaining)
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
