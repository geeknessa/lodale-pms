import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Compass,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  MoreHorizontal,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings,
  User,
  X,
} from "lucide-react";
import { Logo } from "../components/Logo";
import Avatar from "../components/Avatar";
import ThemeToggle from "../components/ThemeToggle";
import DashboardTour from "../components/DashboardTour";
import { Button } from "../components/ui";
import { NAVIGATION_BY_ROLE, PRIMARY_ACTION_BY_ROLE } from "../config/navigation";
import { useNotifications } from "../hooks/useNotifications";
import { useSignOut } from "../hooks/useSignOut";
import { useProfileSync } from "../hooks/useProfileSync";
import { useActingFor } from "../context/ActingForContext";
import { resetDemoData } from "../lib/demoStore";
import { resetApp } from "../lib/resetApp";
import { advanceDemoTime, jumpToDate, now, nowDate, resetDemoTime } from "../lib/demoStore/clock";
import { runDueJobs } from "../lib/notifications/scheduler";
import { formatRelativeTime } from "../lib/notifications/renderer";
import { playNotificationSound, registerSoundGestureListener } from "../lib/notifications/sound";
import { clearTourSeen } from "../config/tours";
import { triggerToast } from "../context/ToastContext";
import { IS_MOCK_MODE } from "../lib/mode";

function isUrgentNotification(n) {
  if (!n) return false;
  const prio = String(n.priority || n.severity || "").toLowerCase();
  if (prio === "urgent" || prio === "high" || prio === "critical") return true;
  const key = String(n.eventKey || n.type || n.title || "").toLowerCase();
  return key.includes("overdue") || key.includes("urgent") || key.includes("dispute") || key.includes("rejected") || key.includes("failed");
}

function getNavItemCategories(itemId, role) {
  switch (itemId) {
    case "applications":
      return ["applications"];
    case "maintenance":
      return ["maintenance"];
    case "chat":
      return ["chat"];
    case "support":
      return ["support"];
    case "receipts":
    case "accounting":
    case "finance-receipts":
    case "finance":
      return ["receipts", "payments"];
    case "documents":
      return ["leases"];
    case "managers":
      return ["managers"];
    case "properties":
      return ["properties"];
    case "tenants":
      return ["tenants"];
    case "search":
      return role === "tenant" ? ["properties", "listings"] : [];
    case "users":
      return ["users"];
    case "listings":
      return ["listings"];
    case "reviews":
      return ["reviews"];
    case "payments":
      return ["payments"];
    default:
      return [];
  }
}

function getNavAttention(itemId, categoryCounts, notifications, role) {
  const cats = getNavItemCategories(itemId, role);
  if (cats.length === 0) return { count: 0, urgent: false };

  let count = 0;
  for (const c of cats) {
    if (c === "payments" && cats.includes("receipts")) {
      // Avoid double counting if receipts already mirrors payments
      count = Math.max(count, Number(categoryCounts?.[c] || 0));
    } else {
      count += Number(categoryCounts?.[c] || 0);
    }
  }

  const urgent =
    count > 0 &&
    Array.isArray(notifications) &&
    notifications.some(
      (n) =>
        !n.is_read &&
        !n.deletedAt &&
        cats.includes(String(n.category || "").toLowerCase()) &&
        isUrgentNotification(n)
    );

  return { count, urgent };
}

function formatToday() {
  return new Intl.DateTimeFormat("en-NG", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(nowDate());
}

function isSameDemoDay(iso) {
  if (!iso) return false;
  const d = new Date(iso);
  const n = new Date(now());
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
}

export default function DashboardLayout({ role = "landlord" }) {
  const navigate = useNavigate();
  const location = useLocation();
  const signOut = useSignOut();
  const { profile } = useProfileSync();
  const [bellPulsing, setBellPulsing] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const bellPulseTimerRef = useRef(null);

  useEffect(() => {
    registerSoundGestureListener();
    return () => {
      if (bellPulseTimerRef.current) clearTimeout(bellPulseTimerRef.current);
    };
  }, []);

  const { notifications, unreadCount, categoryCounts, markAsRead, markAllAsRead } = useNotifications({
    onNewNotification: (n) => {
      if (n?.title) {
        triggerToast(n.title, "info");
        setLiveAnnouncement(`New notification: ${n.title}${n.message ? `. ${n.message}` : ""}`);
      }
      setBellPulsing(true);
      if (bellPulseTimerRef.current) clearTimeout(bellPulseTimerRef.current);
      bellPulseTimerRef.current = setTimeout(() => setBellPulsing(false), 10_000);

      const activeUserId =
        profile?.id ||
        (typeof sessionStorage !== "undefined" ? sessionStorage.getItem("db_user_id") : null) ||
        (typeof localStorage !== "undefined" ? localStorage.getItem("db_user_id") : null);
      playNotificationSound({
        urgent: isUrgentNotification(n),
        userId: activeUserId,
        actorId: n?.actorId || n?.actor_id,
      });
    },
  });

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState(() => ({
    finance: location.pathname.includes("/finance"),
    "safety-group": true,
    "business-group": true,
  }));
  const [notifOpen, setNotifOpen] = useState(false);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const { landlords, selectedLandlordId, selectedLandlord, setSelectedLandlordId } = useActingFor();

  const navItems = NAVIGATION_BY_ROLE[role] || NAVIGATION_BY_ROLE.landlord;
  const primaryAction = PRIMARY_ACTION_BY_ROLE[role];
  const displayName =
    [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") ||
    profile?.email ||
    "Lodale User";
  const chatPath =
    role === "admin" ? "/admin/support" : `/dashboard/${role}/chat`;
  const settingsPath =
    role === "admin" ? "/admin/profile" : `/dashboard/${role}/settings`;
  const profilePath =
    role === "admin" ? "/admin/profile" : `/dashboard/${role}/profile`;

  const toggleGroup = (id) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleNotificationClick = (notif) => {
    markAsRead(notif.id);
    setNotifOpen(false);
    if (notif.link) {
      navigate(notif.link);
      return;
    }
    const type = String(notif.category || notif.type || "").toLowerCase();
    const isReceiptType = type.includes("receipt") || type.includes("payment_succeeded");
    const isInvoiceType = type.includes("invoice") || type.includes("rent");
    const openQ = notif.entity_id
      ? `?open=${encodeURIComponent(
        isReceiptType
          ? `receipt:${notif.entity_id}`
          : isInvoiceType
            ? `invoice:${notif.entity_id}`
            : notif.entity_id
      )}`
      : "";
    if (role === "landlord" || role === "manager") {
      if (type.includes("application")) navigate(`/dashboard/${role}/applications${openQ}`);
      else if (type.includes("maintenance")) navigate(`/dashboard/${role}/maintenance${openQ}`);
      else if (type.includes("message") || type.includes("chat")) navigate(`/dashboard/${role}/chat${openQ}`);
      else if (type.includes("lease") || type.includes("tenant")) navigate(`/dashboard/${role}/documents${openQ}`);
      else if (type.includes("receipt") || type.includes("invoice") || type.includes("payment")) navigate(`/dashboard/${role}/finance/receipts${openQ}`);
      else if (type.includes("property") || type.includes("listing")) navigate(`/dashboard/${role}/properties${openQ}`);
    } else if (role === "tenant") {
      if (type.includes("application")) navigate(`/dashboard/tenant/applications${openQ}`);
      else if (type.includes("message") || type.includes("chat")) navigate(`/dashboard/tenant/chat${openQ}`);
      else if (type.includes("lease") || type.includes("tenancy")) navigate(`/dashboard/tenant/documents${openQ}`);
      else if (type.includes("rent") || type.includes("invoice") || type.includes("receipt")) navigate(`/dashboard/tenant/receipts${openQ}`);
    } else if (role === "admin") {
      navigate(`/admin/notifications`);
    }
  };

  const activeTitle = (() => {
    for (const item of navItems) {
      if (item.to && location.pathname.startsWith(item.to)) return item.label;
      if (item.children) {
        const match = item.children.find((c) => location.pathname.startsWith(c.to));
        if (match) return match.label;
      }
    }
    return "Dashboard";
  })();

  useEffect(() => {
    document.title = unreadCount > 0 ? `(${unreadCount}) ${activeTitle} · Lodale` : `${activeTitle} · Lodale`;
  }, [activeTitle, unreadCount]);

  useEffect(() => {
    if (!IS_MOCK_MODE && location.pathname) {
      import("../lib/apiClient")
        .then(({ apiClient }) =>
          apiClient("/notifications/seen", { method: "PATCH", body: { route: location.pathname } }).catch(() => { })
        )
        .catch(() => { });
    }
  }, [location.pathname]);

  const contextualPrimaryAction = (() => {
    if (role === "landlord" || role === "manager") {
      if (location.pathname.includes("/home") || location.pathname.includes("/properties")) {
        return role === "landlord"
          ? { label: "Add New Property", to: "/dashboard/landlord/add-property" }
          : { label: "View Properties", to: "/dashboard/manager/properties" };
      }
      if (location.pathname.includes("/finance/receipts")) {
        return { label: "Generate Invoice", to: `/dashboard/${role}/finance/receipts?action=new` };
      }
      if (location.pathname.includes("/tenants")) {
        return { label: "Invite Tenant", to: `/dashboard/${role}/tenants?action=invite` };
      }
      return null;
    }
    return primaryAction;
  })();

  const isHomePage =
    location.pathname === `/dashboard/${role}/home` ||
    (role === "admin" && location.pathname === "/admin/overview");

  const renderNavContent = (isMobile = false) => {
    const tenantBottomIds = ["home", "search", "applications", "chat"];
    const visibleNavItems =
      isMobile && role === "tenant"
        ? navItems.filter((item) => !tenantBottomIds.includes(item.id))
        : navItems;

    return (
      <div className="flex h-full flex-col justify-between p-3 text-[var(--lodale-sidebar-ink)]">
        <div className="flex-1 min-h-0 flex flex-col space-y-4 overflow-y-auto no-scrollbar">
          <div className="flex items-center justify-between px-2 py-1 shrink-0">
            {(!collapsed || isMobile) && <Logo variant="white" />}
            {isMobile ? (
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-[12px] p-1.5 text-white/80 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-accent)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCollapsed((c) => !c)}
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                className="rounded-[12px] p-1.5 text-white/80 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-accent)] cursor-pointer"
              >
                {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
              </button>
            )}
          </div>

          <nav data-tour="sidebar-nav" aria-label="Sidebar Navigation" className="flex-1 overflow-y-auto no-scrollbar pr-1 space-y-1">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              if (item.children) {
                const isOpen = Boolean(openGroups[item.id]);
                const groupAtt = getNavAttention(item.id, categoryCounts, notifications, role);
                return (
                  <div key={item.id} className="space-y-1">
                    <button
                      type="button"
                      data-tour={!isMobile ? `nav-${item.id}` : undefined}
                      onClick={() => toggleGroup(item.id)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between rounded-[12px] px-3 py-2 text-sm font-medium text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-accent)] cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="relative inline-flex shrink-0">
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          {groupAtt.count > 0 && collapsed && !isMobile && (
                            <span
                              data-attention-pulse="true"
                              data-attention-urgent={groupAtt.urgent ? "true" : "false"}
                              aria-label={`${item.label}: ${groupAtt.count} unread`}
                              className={`lodale-pulse-dot absolute -top-1 -right-1 ${groupAtt.urgent ? "lodale-pulse-dot-urgent" : ""}`}
                            />
                          )}
                        </span>
                        {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                      </span>
                      {(!collapsed || isMobile) && (
                        <span className="flex items-center gap-2 shrink-0">
                          {groupAtt.count > 0 && (
                            <span
                              className="inline-flex items-center gap-1.5"
                              aria-label={`${item.label}: ${groupAtt.count} unread`}
                            >
                              <span
                                data-attention-pulse="true"
                                data-attention-urgent={groupAtt.urgent ? "true" : "false"}
                                className={`lodale-pulse-dot ${groupAtt.urgent ? "lodale-pulse-dot-urgent" : ""}`}
                              />
                              <span
                                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${groupAtt.urgent
                                  ? "bg-[var(--lodale-danger)] text-white"
                                  : "bg-[var(--lodale-accent)] text-[#07130D]"
                                  }`}
                              >
                                {groupAtt.count > 99 ? "99+" : groupAtt.count}
                              </span>
                            </span>
                          )}
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`}
                            aria-hidden="true"
                          />
                        </span>
                      )}
                    </button>
                    {isOpen && (!collapsed || isMobile) && (
                      <div className="ml-4 space-y-1 border-l border-white/15 pl-2.5">
                        {item.children.map((child) => {
                          const ChildIcon = child.icon;
                          const childAtt = getNavAttention(child.id, categoryCounts, notifications, role);
                          return (
                            <NavLink
                              key={child.id}
                              to={child.to}
                              onClick={() => isMobile && setMobileOpen(false)}
                              className={({ isActive }) =>
                                `flex items-center justify-between gap-2 rounded-[12px] px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-accent)] ${isActive
                                  ? "bg-[var(--lodale-sidebar-active)] text-white"
                                  : "text-white/75 hover:bg-white/10 hover:text-white"
                                }`
                              }
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <ChildIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span className="truncate">{child.label}</span>
                              </span>
                              {childAtt.count > 0 && (
                                <span
                                  className="inline-flex items-center gap-1.5 shrink-0"
                                  aria-label={`${child.label}: ${childAtt.count} unread`}
                                >
                                  <span
                                    data-attention-pulse="true"
                                    data-attention-urgent={childAtt.urgent ? "true" : "false"}
                                    className={`lodale-pulse-dot ${childAtt.urgent ? "lodale-pulse-dot-urgent" : ""}`}
                                  />
                                  <span
                                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${childAtt.urgent
                                      ? "bg-[var(--lodale-danger)] text-white"
                                      : "bg-[var(--lodale-accent)] text-[#07130D]"
                                      }`}
                                  >
                                    {childAtt.count > 99 ? "99+" : childAtt.count}
                                  </span>
                                </span>
                              )}
                            </NavLink>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              const att = getNavAttention(item.id, categoryCounts, notifications, role);
              return (
                <NavLink
                  key={item.id}
                  to={item.to}
                  data-tour={!isMobile ? `nav-${item.id}` : undefined}
                  onClick={() => isMobile && setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center justify-between rounded-[12px] px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-accent)] ${isActive
                      ? "bg-[var(--lodale-sidebar-active)] text-white shadow-sm"
                      : "text-white/80 hover:bg-white/10 hover:text-white"
                    }`
                  }
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="relative inline-flex shrink-0">
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {att.count > 0 && collapsed && !isMobile && (
                        <span
                          data-attention-pulse="true"
                          data-attention-urgent={att.urgent ? "true" : "false"}
                          aria-label={`${item.label}: ${att.count} unread`}
                          className={`lodale-pulse-dot absolute -top-1 -right-1 ${att.urgent ? "lodale-pulse-dot-urgent" : ""}`}
                        />
                      )}
                    </span>
                    {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                  </span>
                  {att.count > 0 && (!collapsed || isMobile) && (
                    <span
                      className="inline-flex items-center gap-1.5 shrink-0"
                      aria-label={`${item.label}: ${att.count} unread`}
                    >
                      <span
                        data-attention-pulse="true"
                        data-attention-urgent={att.urgent ? "true" : "false"}
                        className={`lodale-pulse-dot ${att.urgent ? "lodale-pulse-dot-urgent" : ""}`}
                      />
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${att.urgent
                          ? "bg-[var(--lodale-danger)] text-white"
                          : "bg-[var(--lodale-accent)] text-[#07130D]"
                          }`}
                      >
                        {att.count > 99 ? "99+" : att.count}
                      </span>
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 mt-2 shrink-0 border-t border-white/15 space-y-1">
          <button
            type="button"
            onClick={signOut}
            className="flex w-full items-center gap-2.5 rounded-[12px] px-3 py-2 text-sm font-medium text-red-300 hover:bg-red-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            {(!collapsed || isMobile) && <span>Sign Out</span>}
          </button>
          {IS_MOCK_MODE && (!collapsed || isMobile) && (
            <p className="px-3 pt-1 text-[11px] font-medium text-white/50">
              Demo data
            </p>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-[var(--lodale-bg)] text-[var(--lodale-ink)]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 h-screen sticky top-0 bg-[var(--lodale-sidebar-bg)] border-r border-[var(--lodale-border)] transition-all duration-200 ${collapsed ? "w-16" : "w-64"
          }`}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden bg-black/50 backdrop-blur-xs"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="w-72 h-full bg-[var(--lodale-sidebar-bg)] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderNavContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 px-4 md:px-6 h-16 bg-[var(--lodale-surface)]/95 backdrop-blur border-b border-[var(--lodale-border)]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label={unreadCount > 0 ? `Open navigation menu (${unreadCount} unread)` : "Open navigation menu"}
              className="relative md:hidden rounded-[12px] p-2 text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] cursor-pointer"
            >
              <Menu className="h-5 w-5" />
              {unreadCount > 0 && (
                <span
                  data-attention-pulse="true"
                  className="lodale-pulse-dot absolute top-1.5 right-1.5"
                />
              )}
            </button>
            {!isHomePage && role !== "admin" && (
              <div className="min-w-0 md:hidden">
                <span className="text-xs font-semibold uppercase tracking-wide text-[var(--lodale-ink-muted)] truncate">
                  {activeTitle}
                </span>
              </div>
            )}
            {role === "manager" && selectedLandlord && (
              landlords.length > 1 ? (
                <select
                  data-tour="landlord-switcher"
                  aria-label="Managing for landlord"
                  value={selectedLandlordId}
                  onChange={(e) => setSelectedLandlordId(e.target.value)}
                  className="hidden sm:block h-8 rounded-[10px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] px-2.5 text-xs font-medium text-[var(--lodale-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)]"
                >
                  {landlords.map((l) => (
                    <option key={l.landlordId} value={l.landlordId}>
                      Managing for {l.landlordName}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="hidden sm:inline-flex items-center rounded-[10px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] px-2.5 py-1 text-xs font-medium text-[var(--lodale-ink)]">
                  Managing for {selectedLandlord.landlordName}
                </span>
              )
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden lg:inline-flex items-center rounded-full bg-[var(--lodale-surface-muted)] px-3 py-1 text-xs font-medium text-[var(--lodale-ink-muted)] tabular-nums">
              {formatToday()}
            </span>

            {role !== "admin" && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setTourOpen(true)}
                className="hidden md:inline-flex"
              >
                <Compass className="h-4 w-4" />
                <span>Take a Tour</span>
              </Button>
            )}

            {contextualPrimaryAction && (
              <Button
                data-tour="primary-action"
                variant="primary"
                size="sm"
                onClick={() => navigate(contextualPrimaryAction.to)}
                className="hidden md:inline-flex"
              >
                {role === "tenant" ? <Search className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                <span>{contextualPrimaryAction.label}</span>
              </Button>
            )}

            {/* Notifications Bell */}
            <div className="relative" data-tour="notifications">
              <div role="status" aria-live="polite" className="sr-only">
                {liveAnnouncement}
              </div>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setAvatarMenuOpen(false);
                  setBellPulsing(false);
                }}
                aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
                data-bell-pulse={bellPulsing ? "true" : "false"}
                className={`relative rounded-[12px] p-2 text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] cursor-pointer ${bellPulsing ? "lodale-bell-pulse" : ""}`}
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span
                    aria-label={`${unreadCount} unread notifications`}
                    className="absolute -top-0.5 -right-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--lodale-danger)] px-1 text-[10px] font-bold text-white tabular-nums"
                  >
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 bg-black/30 z-40 sm:hidden"
                    onClick={() => setNotifOpen(false)}
                    aria-hidden="true"
                  />
                  <div
                    role="dialog"
                    aria-label="Notifications panel"
                    onKeyDown={(e) => e.key === "Escape" && setNotifOpen(false)}
                    className="fixed inset-x-0 bottom-0 sm:inset-auto sm:absolute sm:right-0 sm:mt-2 sm:w-80 rounded-t-[20px] sm:rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] shadow-[var(--shadow-lg)] p-3 z-50"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-[var(--lodale-border)]">
                      <span className="text-xs font-bold text-[var(--lodale-ink)]">Notifications</span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllAsRead}
                          className="text-xs font-medium text-[var(--lodale-primary)] hover:underline cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-[65vh] sm:max-h-72 overflow-y-auto divide-y divide-[var(--lodale-border)]">
                      {notifications.length === 0 ? (
                        <p className="py-6 text-center text-xs text-[var(--lodale-ink-muted)]">
                          You&apos;re all caught up.
                        </p>
                      ) : (
                        (() => {
                          const currentMs = now();
                          const latest = notifications.slice(0, 8);
                          const today = latest.filter((n) => isSameDemoDay(n.createdAt || n.created_at));
                          const earlier = latest.filter((n) => !isSameDemoDay(n.createdAt || n.created_at));
                          const renderSection = (label, items) =>
                            items.length > 0 && (
                              <div key={label} className="py-1">
                                <p className="px-1 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--lodale-ink-muted)]">
                                  {label}
                                </p>
                                {items.map((n) => (
                                  <button
                                    key={n.id}
                                    type="button"
                                    onClick={() => handleNotificationClick(n)}
                                    className={`w-full text-left py-2 px-1.5 hover:bg-[var(--lodale-surface-muted)]/60 rounded cursor-pointer ${n.is_read ? "opacity-75" : "bg-[var(--lodale-primary-soft)]/20"
                                      }`}
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        {!n.is_read && (
                                          <span className="h-1.5 w-1.5 rounded-full bg-[var(--lodale-primary)] shrink-0" />
                                        )}
                                        <p className="text-xs font-semibold text-[var(--lodale-ink)] truncate">
                                          {n.title || "Update"}
                                        </p>
                                      </div>
                                      <span className="text-[10px] text-[var(--lodale-ink-muted)] shrink-0">
                                        {formatRelativeTime(n.createdAt || n.created_at, currentMs)}
                                      </span>
                                    </div>
                                    <p className="text-xs text-[var(--lodale-ink-muted)] line-clamp-2">
                                      {n.body || n.message}
                                    </p>
                                  </button>
                                ))}
                              </div>
                            );
                          return (
                            <>
                              {renderSection("Today", today)}
                              {renderSection("Earlier", earlier)}
                            </>
                          );
                        })()
                      )}
                    </div>
                    <div className="pt-2 mt-1 border-t border-[var(--lodale-border)] flex justify-center">
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate(role === "admin" ? "/admin/notifications" : `/dashboard/${role}/notifications`);
                        }}
                        className="text-xs font-semibold text-[var(--lodale-primary)] hover:underline cursor-pointer"
                      >
                        View all
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Messages shortcut (desktop; inside avatar menu on mobile) */}
            <button
              type="button"
              onClick={() => navigate(chatPath)}
              aria-label="Messages"
              className="hidden md:inline-flex rounded-[12px] p-2 text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] cursor-pointer"
            >
              <MessageSquare className="h-4 w-4" />
            </button>

            <div className="hidden md:block">
              <ThemeToggle className="text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)]" />
            </div>

            {/* Avatar Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setAvatarMenuOpen((o) => !o);
                  setNotifOpen(false);
                }}
                aria-label="Account menu"
                className="flex items-center gap-2 rounded-[12px] p-1 hover:bg-[var(--lodale-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] cursor-pointer"
              >
                <Avatar src={profile?.avatar_url} name={displayName} className="h-8 w-8 rounded-full" />
              </button>

              {avatarMenuOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] shadow-[var(--shadow-lg)] p-2 z-50 space-y-1">
                  <div className="px-2.5 py-1.5 border-b border-[var(--lodale-border)]">
                    <p className="text-xs font-bold truncate text-[var(--lodale-ink)]">{displayName}</p>
                    <p className="text-[11px] capitalize text-[var(--lodale-ink-muted)]">{role}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarMenuOpen(false);
                      navigate(profilePath);
                    }}
                    className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-xs font-medium text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)] cursor-pointer"
                  >
                    <User className="h-3.5 w-3.5" />
                    <span>Profile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarMenuOpen(false);
                      navigate(role === "admin" ? "/admin/notifications" : `/dashboard/${role}/notifications`);
                    }}
                    className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-xs font-medium text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)] cursor-pointer"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    <span>Notifications</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarMenuOpen(false);
                      navigate(settingsPath);
                    }}
                    className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-xs font-medium text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)] cursor-pointer"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    <span>Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarMenuOpen(false);
                      navigate(chatPath);
                    }}
                    className="flex md:hidden w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-xs font-medium text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)] cursor-pointer"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Messages</span>
                  </button>
                  {role !== "admin" && (
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarMenuOpen(false);
                        clearTourSeen(role);
                        setTourOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-xs font-medium text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)] cursor-pointer"
                    >
                      <Compass className="h-3.5 w-3.5" />
                      <span>Restart tours</span>
                    </button>
                  )}
                  <div className="flex md:hidden items-center justify-between rounded-[10px] px-2.5 py-1 text-xs font-medium text-[var(--lodale-ink)]">
                    <span>Theme</span>
                    <ThemeToggle className="text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)]" />
                  </div>
                  {IS_MOCK_MODE && (
                    <div className="pt-1 mt-1 border-t border-[var(--lodale-border)] space-y-1">
                      <p className="px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--lodale-ink-muted)] flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        <span>Demo Tools ({formatToday()} {nowDate().toTimeString().slice(0, 5)})</span>
                      </p>
                      <div className="grid grid-cols-4 gap-1 px-1.5">
                        {[
                          { label: "+1h", ms: 3600000 },
                          { label: "+1d", ms: 86400000 },
                          { label: "+48h", ms: 48 * 3600000 },
                          { label: "+72h", ms: 72 * 3600000 },
                        ].map((step) => (
                          <button
                            key={step.label}
                            type="button"
                            onClick={() => {
                              advanceDemoTime(step.ms);
                              const res = runDueJobs();
                              triggerToast(
                                `Clock advanced ${step.label}${res.jobsTriggered.length ? ` (${res.jobsTriggered.length} jobs)` : ""}.`,
                                "info"
                              );
                            }}
                            className="rounded-[8px] border border-[var(--lodale-border)] px-1.5 py-1 text-[11px] font-medium text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)] cursor-pointer"
                          >
                            {step.label}
                          </button>
                        ))}
                      </div>
                      <div className="px-1.5">
                        <input
                          type="date"
                          aria-label="Jump to demo date"
                          onChange={(e) => {
                            if (!e.target.value) return;
                            jumpToDate(`${e.target.value}T10:00:00.000Z`);
                            const res = runDueJobs();
                            triggerToast(`Jumped to ${e.target.value} (${res.jobsTriggered.length} jobs).`, "info");
                          }}
                          className="w-full rounded-[8px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] px-2 py-1 text-[11px] text-[var(--lodale-ink)]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const res = runDueJobs();
                          triggerToast(
                            `Scheduled jobs ran (${res.jobsTriggered.length} triggered).`,
                            "info"
                          );
                        }}
                        className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-xs font-medium text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)] cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Run scheduled jobs now</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAvatarMenuOpen(false);
                          navigate("/dev/outbox");
                        }}
                        className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-xs font-medium text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)] cursor-pointer"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        <span>Open outbox</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAvatarMenuOpen(false);
                          resetDemoTime();
                          resetDemoData();
                          triggerToast("Demo data has been reset to initial seed.", "success");
                          window.location.reload();
                        }}
                        className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-xs font-medium text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)] cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Reset demo data</span>
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarMenuOpen(false);
                      resetApp({ redirectTo: "/login" });
                    }}
                    className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-xs font-medium text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Sign out and clear this device</span>
                  </button>
                  <button
                    type="button"
                    onClick={signOut}
                    className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-xs font-medium text-[var(--lodale-danger)] hover:bg-[var(--lodale-danger-soft)] cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className={`flex-1 min-w-0 p-4 md:p-6 lg:p-8 ${role === "tenant" ? "pb-24 md:pb-8" : ""}`}>
          {role === "manager" && !selectedLandlord ? (
            <div className="max-w-lg mx-auto my-12 rounded-[24px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-6 sm:p-8 space-y-5 shadow-[var(--shadow-sm)]">
              <div>
                <h1 className="font-display text-2xl font-bold text-[var(--lodale-ink)]">Choose a landlord</h1>
                <p className="text-sm text-[var(--lodale-ink-muted)] mt-1">
                  Select which landlord&apos;s portfolio you are managing right now.
                </p>
              </div>
              <div className="space-y-2.5">
                {landlords.map((l) => (
                  <button
                    key={l.landlordId}
                    type="button"
                    onClick={() => setSelectedLandlordId(l.landlordId)}
                    className="w-full text-left rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-4 hover:border-[var(--lodale-primary)] transition-colors cursor-pointer"
                  >
                    <p className="font-semibold text-sm text-[var(--lodale-ink)]">{l.landlordName}</p>
                    <p className="text-xs text-[var(--lodale-ink-muted)] mt-0.5">
                      {(l.propertyIds || []).length > 0 ? `${l.propertyIds.length} assigned properties` : "Assigned portfolio"}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <Outlet />
          )}
        </main>
      </div>

      {role === "tenant" && (
        <nav
          aria-label="Tenant mobile navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-5 border-t border-[var(--lodale-border)] bg-[var(--lodale-surface)]/95 backdrop-blur px-1 py-1"
        >
          {[
            { id: "home", label: "Home", to: "/dashboard/tenant/home", icon: LayoutDashboard },
            { id: "search", label: "Search", to: "/dashboard/tenant/search", icon: Search },
            { id: "applications", label: "Apps", to: "/dashboard/tenant/applications", icon: ClipboardList },
            { id: "chat", label: "Chat", to: "/dashboard/tenant/chat", icon: MessageSquare },
          ].map((tab) => {
            const TabIcon = tab.icon;
            const tabAtt = getNavAttention(tab.id, categoryCounts, notifications, role);
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                className={({ isActive }) =>
                  `relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[10px] text-[10px] font-medium ${isActive ? "text-[var(--lodale-primary)] font-semibold" : "text-[var(--lodale-ink-muted)]"
                  }`
                }
              >
                <span className="relative inline-flex">
                  <TabIcon className="h-4 w-4" aria-hidden="true" />
                  {tabAtt.count > 0 && (
                    <span
                      data-attention-pulse="true"
                      data-attention-urgent={tabAtt.urgent ? "true" : "false"}
                      aria-label={`${tab.label}: ${tabAtt.count} unread`}
                      className={`lodale-pulse-dot absolute -top-1 -right-1.5 ${tabAtt.urgent ? "lodale-pulse-dot-urgent" : ""}`}
                    />
                  )}
                </span>
                <span>{tab.label}</span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[10px] text-[10px] font-medium text-[var(--lodale-ink-muted)] cursor-pointer"
          >
            <span className="relative inline-flex">
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
              {(categoryCounts.maintenance > 0 || categoryCounts.receipts > 0 || categoryCounts.leases > 0) && (
                <span
                  data-attention-pulse="true"
                  aria-label="More menu has unread items"
                  className="lodale-pulse-dot absolute -top-1 -right-1.5"
                />
              )}
            </span>
            <span>More</span>
          </button>
        </nav>
      )}

      <DashboardTour isOpen={tourOpen} onClose={() => setTourOpen(false)} role={role} />
    </div>
  );
}

