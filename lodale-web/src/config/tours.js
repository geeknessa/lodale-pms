export const TOURS_BY_ROLE = {
  tenant: [
    {
      id: "tenant-nav",
      target: '[data-tour="sidebar-nav"]',
      mobileTarget: '[data-tour="mobile-nav-home"]',
      title: "Home & quick navigation",
      description: "Switch between Home, Search, Applications, Maintenance, Receipts, and Chat anytime.",
      mobileDescription: "Use the bottom bar to switch between Home, Search, Applications, Receipts, and More.",
    },
    {
      id: "tenant-search-tab",
      target: '[data-tour="nav-search"]',
      mobileTarget: '[data-tour="mobile-nav-search"]',
      title: "Search verified homes",
      description: "Open Search to browse verified Nigerian properties by city, type, and amenities.",
    },
    {
      id: "tenant-apps-tab",
      target: '[data-tour="nav-applications"]',
      mobileTarget: '[data-tour="mobile-nav-applications"]',
      title: "Applications",
      description: "Track your submitted applications, viewing slots, and landlord offers.",
    },
    {
      id: "tenant-receipts-tab",
      target: '[data-tour="nav-receipts"]',
      mobileTarget: '[data-tour="mobile-nav-receipts"]',
      title: "Receipts & payments",
      description: "View invoices, pay rent securely, and download QR-verified receipts.",
    },
    {
      id: "tenant-more-tab",
      target: '[data-tour="nav-documents"]',
      mobileTarget: '[data-tour="mobile-nav-more"]',
      title: "Documents, Maintenance & More",
      description: "Access Documents, Maintenance, Chat, Settings, and Profile from the sidebar.",
      mobileDescription: "Tap More to open Documents, Maintenance, Chat, Settings, and Profile.",
    },
    {
      id: "tenant-primary-action",
      target: '[data-tour="primary-action"]',
      mobileTarget: '[data-tour="primary-action"]',
      title: "Search Homes",
      description: "Use the top-bar Search Homes button from any page to jump straight to listings.",
    },
    {
      id: "tenant-notifs",
      target: '[data-tour="notifications"]',
      mobileTarget: '[data-tour="notifications"]',
      title: "Rent & application alerts",
      description: "Get instant updates on invoices, maintenance tickets, and landlord replies.",
    },
    {
      id: "tenant-avatar",
      target: '[data-tour="avatar-menu"]',
      mobileTarget: '[data-tour="avatar-menu"]',
      title: "Account & Settings",
      description: "Open your account menu for Profile, Settings, theme, tours, and Sign Out.",
    },
  ],
  landlord: [
    {
      id: "landlord-nav",
      target: '[data-tour="sidebar-nav"]',
      mobileTarget: '[data-tour="mobile-menu-trigger"]',
      title: "Portfolio navigation",
      description: "Your sidebar gives one-click access to Properties, Tenants, Applications, Finance, Documents, Maintenance, and Managers.",
      mobileDescription: "Tap the menu button to open Properties, Tenants, Applications, Finance, Documents, Maintenance, and Managers.",
    },
    {
      id: "landlord-nav-properties",
      target: '[data-tour="nav-properties"]',
      mobileTarget: '[data-tour="nav-properties"]',
      requiresDrawer: "mobileMenu",
      title: "Properties",
      description: "Add new properties, configure units and annual rent plans, and monitor listing approval status.",
    },
    {
      id: "landlord-nav-tenants",
      target: '[data-tour="nav-tenants"]',
      mobileTarget: '[data-tour="nav-tenants"]',
      requiresDrawer: "mobileMenu",
      title: "Tenants",
      description: "View active tenants, send rent reminders, invite tenants, or message them directly.",
    },
    {
      id: "landlord-nav-applications",
      target: '[data-tour="nav-applications"]',
      mobileTarget: '[data-tour="nav-applications"]',
      requiresDrawer: "mobileMenu",
      title: "Applications",
      description: "Review verified applicants, compare candidates side by side, approve applications, and generate leases.",
    },
    {
      id: "landlord-nav-finance",
      target: '[data-tour="nav-finance"]',
      mobileTarget: '[data-tour="nav-finance"]',
      requiresDrawer: "mobileMenu",
      title: "Finance",
      description: "Create itemised invoices, track rent collected, and issue QR-verified receipts.",
    },
    {
      id: "landlord-kpis",
      target: '[data-tour="kpi-cards"]',
      mobileTarget: '[data-tour="kpi-cards"]',
      title: "Portfolio KPIs",
      description: "Track properties, active tenants, this month's rent received, and total collected revenue.",
    },
    {
      id: "landlord-income",
      target: '[data-tour="income-overview"]',
      mobileTarget: '[data-tour="income-overview"]',
      title: "Rental Income Overview",
      description: "Compare collected rent vs expected rent across months and switch between time periods.",
    },
    {
      id: "landlord-attention",
      target: '[data-tour="needs-attention"]',
      mobileTarget: '[data-tour="needs-attention"]',
      title: "Needs Attention",
      description: "Action items like overdue rent, new applications, open maintenance, and expiring leases surface here.",
    },
    {
      id: "landlord-action",
      target: '[data-tour="primary-action"]',
      mobileTarget: '[data-tour="primary-action"]',
      title: "Quick primary action",
      description: "Publish a new property, invite a tenant, or generate an invoice right from the top bar.",
    },
    {
      id: "landlord-notifs",
      target: '[data-tour="notifications"]',
      mobileTarget: '[data-tour="notifications"]',
      title: "Notifications",
      description: "See application updates, maintenance requests, and payment alerts.",
    },
    {
      id: "landlord-avatar",
      target: '[data-tour="avatar-menu"]',
      mobileTarget: '[data-tour="avatar-menu"]',
      title: "Account menu",
      description: "Access Profile, Notifications, Settings, theme toggle, tours, and Sign Out.",
    },
  ],
  manager: [
    {
      id: "manager-switcher",
      target: '[data-tour="landlord-switcher"]',
      mobileTarget: '[data-tour="mobile-menu-trigger"]',
      title: "Switch landlord portfolio",
      description: "Choose which landlord's properties and tenants you are actively managing.",
      mobileDescription: "Open the menu to navigate assigned properties, tenants, applications, and maintenance.",
    },
    {
      id: "manager-nav",
      target: '[data-tour="sidebar-nav"]',
      mobileTarget: '[data-tour="mobile-menu-trigger"]',
      title: "Delegated operations",
      description: "Access assigned properties, tenants, applications, maintenance tickets, and receipts within your granted permissions.",
      mobileDescription: "Use the navigation drawer to switch between assigned pages.",
    },
    {
      id: "manager-kpis",
      target: '[data-tour="kpi-cards"]',
      mobileTarget: '[data-tour="kpi-cards"]',
      title: "Assigned portfolio KPIs",
      description: "Monitor assigned properties, active tenants, and either financials or open tasks based on your permissions.",
    },
    {
      id: "manager-attention",
      target: '[data-tour="needs-attention"]',
      mobileTarget: '[data-tour="needs-attention"]',
      title: "Action queue",
      description: "Stay on top of overdue rent, new applications, open maintenance, and landlord approval requests.",
    },
    {
      id: "manager-action",
      target: '[data-tour="primary-action"]',
      mobileTarget: '[data-tour="primary-action"]',
      title: "Page primary action",
      description: "Run the primary action for the current page from the top bar.",
    },
    {
      id: "manager-notifs",
      target: '[data-tour="notifications"]',
      mobileTarget: '[data-tour="notifications"]',
      title: "Stay updated",
      description: "See approvals, tenant messages, and payment updates in real time.",
    },
  ],
};

export function getTourSteps(role, pathname = "") {
  if (role === "admin") return [];
  const base = TOURS_BY_ROLE[role] || [];
  if (!pathname) return base;
  // Filter page-specific cards when not on home, keeping shell/navigation/action steps
  const isHome = pathname.includes("/home");
  if (isHome) return base;
  return base.filter((s) => !["landlord-kpis", "landlord-income", "landlord-attention", "manager-kpis", "manager-attention"].includes(s.id));
}

export function markTourSeen(role) {
  try {
    localStorage.setItem(`lodale_tour_seen_${role}`, "1");
  } catch {
    // ignore
  }
}

export function clearTourSeen(role) {
  try {
    localStorage.removeItem(`lodale_tour_seen_${role}`);
  } catch {
    // ignore
  }
}

export function hasSeenTour(role) {
  try {
    return localStorage.getItem(`lodale_tour_seen_${role}`) === "1";
  } catch {
    return true;
  }
}
