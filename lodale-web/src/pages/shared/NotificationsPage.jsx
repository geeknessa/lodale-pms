import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck, Trash2, ExternalLink } from "lucide-react";
import {
  PageHeader,
  Card,
  CardContent,
  Button,
  Badge,
  Tabs,
  Select,
  EmptyState,
  formatDate,
} from "../../components/ui";
import { useNotifications } from "../../hooks/useNotifications";
import { useProfileSync } from "../../hooks/useProfileSync";
import { now } from "../../lib/demoStore/clock";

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
  const cat = String(n.category || n.type || "system").toLowerCase();
  if (cat.includes("application") || cat.includes("viewing") || cat.includes("guarantor") || cat.includes("offer")) {
    return "applications";
  }
  if (cat.includes("lease") || cat.includes("tenancy")) return "leases";
  if (cat.includes("maintenance")) return "maintenance";
  if (cat.includes("receipt") || cat.includes("invoice") || cat.includes("payment") || cat.includes("rent")) {
    return "receipts";
  }
  if (cat.includes("chat") || cat.includes("message")) return "chat";
  return "system";
}

function fallbackRoute(role, n) {
  const base = role === "admin" ? "/admin" : `/dashboard/${role || "tenant"}`;
  const cat = getCategory(n);
  if (cat === "applications") return `${base}/applications`;
  if (cat === "leases") return `${base}/documents`;
  if (cat === "maintenance") return `${base}/maintenance`;
  if (cat === "chat") return `${base}/chat`;
  if (cat === "receipts") return role === "tenant" ? `${base}/receipts` : `${base}/accounting`;
  return `${base}/home`;
}

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { profile: user } = useProfileSync();
  const role = String(user?.role || user?.primary_role || "tenant").toLowerCase();
  const { notifications, unreadCount, markAsRead, markAllAsRead, deleteNotification } = useNotifications();
  const [statusTab, setStatusTab] = useState("all");
  const [category, setCategory] = useState("all");

  const filtered = useMemo(() => {
    return (notifications || []).filter((n) => {
      if (statusTab === "unread" && n.is_read) return false;
      if (category !== "all" && getCategory(n) !== category) return false;
      return true;
    });
  }, [notifications, statusTab, category]);

  const todayItems = useMemo(() => filtered.filter((n) => isToday(n.created_at)), [filtered]);
  const earlierItems = useMemo(() => filtered.filter((n) => !isToday(n.created_at)), [filtered]);

  const handleOpen = (n) => {
    if (!n.is_read) markAsRead(n.id);
    navigate(n.link || fallbackRoute(role, n));
  };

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
                className={`flex items-start justify-between gap-4 p-4 transition-colors ${n.is_read ? "bg-transparent" : "bg-[var(--lodale-primary-soft)]/25"
                  }`}
              >
                <button
                  type="button"
                  onClick={() => handleOpen(n)}
                  className="flex-1 text-left cursor-pointer space-y-1"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    {!n.is_read && (
                      <span className="h-2 w-2 rounded-full bg-[var(--lodale-primary)] shrink-0" />
                    )}
                    <span className="text-sm font-semibold text-[var(--lodale-ink)]">
                      {n.title || "Notification"}
                    </span>
                    <Badge variant="neutral">{getCategory(n)}</Badge>
                    <span className="text-xs text-[var(--lodale-ink-muted)]">
                      {formatDate(n.created_at)}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--lodale-ink-muted)]">{n.message}</p>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleOpen(n)}
                    aria-label="Open notification"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </Button>
                  {!n.is_read && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => markAsRead(n.id)}
                    >
                      Mark read
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => deleteNotification(n.id)}
                    aria-label="Delete notification"
                  >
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
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        subtitle="Stay updated on applications, viewings, leases, payments, and maintenance."
        actions={
          unreadCount > 0 ? (
            <Button variant="outline" size="sm" onClick={markAllAsRead}>
              <CheckCheck className="w-4 h-4 mr-1.5" />
              Mark all read ({unreadCount})
            </Button>
          ) : null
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
        <div className="w-48">
          <Select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by category"
          >
            <option value="all">All categories</option>
            <option value="applications">Applications</option>
            <option value="leases">Leases</option>
            <option value="receipts">Receipts & Rent</option>
            <option value="maintenance">Maintenance</option>
            <option value="chat">Chat</option>
            <option value="system">System</option>
          </Select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications"
          description={statusTab === "unread" ? "You have read all your notifications." : "New updates will appear here."}
        />
      ) : (
        <div className="space-y-6">
          {renderGroup("Today", todayItems)}
          {renderGroup("Earlier", earlierItems)}
        </div>
      )}
    </div>
  );
}
