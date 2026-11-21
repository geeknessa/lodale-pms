export const TOURS_BY_ROLE = {
  tenant: [
    {
      id: "tenant-nav",
      target: '[data-tour="sidebar-nav"]',
      title: "Navigate your workspace",
      description: "Switch between Home, Search Homes, Applications, Maintenance, Receipts, and Chat anytime.",
    },
    {
      id: "tenant-search",
      target: '[data-tour="primary-action"]',
      title: "Search verified homes",
      description: "Browse verified Nigerian properties by city, type, and amenities.",
    },
    {
      id: "tenant-notifs",
      target: '[data-tour="notifications"]',
      title: "Rent & application alerts",
      description: "Get instant updates on invoices, maintenance tickets, and landlord replies.",
    },
  ],
  landlord: [
    {
      id: "landlord-nav",
      target: '[data-tour="sidebar-nav"]',
      title: "Portfolio navigation",
      description: "Your sidebar gives one-click access to Properties, Tenants, Applications, Finance, Documents, Maintenance, and Managers.",
    },
    {
      id: "landlord-nav-properties",
      target: '[data-tour="nav-properties"]',
      title: "Properties & Units",
      description: "Add new properties, configure units and annual rent plans, and monitor listing approval status.",
    },
    {
      id: "landlord-nav-tenants",
      target: '[data-tour="nav-tenants"]',
      title: "Tenants & Leases",
      description: "View active tenants, send rent reminders, track rent collected through Lodale, or message tenants directly.",
    },
    {
      id: "landlord-nav-applications",
      target: '[data-tour="nav-applications"]',
      title: "Applications pipeline",
      description: "Review verified applicants, compare candidates side by side, approve applications, and generate leases.",
    },
    {
      id: "landlord-nav-finance",
      target: '[data-tour="nav-finance"]',
      title: "Finance, Invoices & Receipts",
      description: "Create itemised invoices, track rent collected, and issue QR-verified receipts.",
    },
    {
      id: "landlord-kpis",
      target: '[data-tour="kpi-cards"]',
      title: "Portfolio KPIs at a glance",
      description: "Track total rent collected, occupied units, upcoming rent due, and pending approvals in real time.",
    },
    {
      id: "landlord-income",
      target: '[data-tour="income-overview"]',
      title: "Rental Income Overview",
      description: "Compare collected rent vs expected rent across months and switch between time periods.",
    },
    {
      id: "landlord-attention",
      target: '[data-tour="needs-attention"]',
      title: "Needs Attention",
      description: "Action items like overdue rent, new applications, open maintenance, and expiring leases surface here.",
    },
    {
      id: "landlord-action",
      target: '[data-tour="primary-action"]',
      title: "Quick primary action",
      description: "Publish a new property, invite a tenant, or generate an invoice right from the top bar.",
    },
  ],
  manager: [
    {
      id: "manager-switcher",
      target: '[data-tour="landlord-switcher"]',
      title: "Switch landlord portfolio",
      description: "Choose which landlord's properties and tenants you are actively managing.",
    },
    {
      id: "manager-nav",
      target: '[data-tour="sidebar-nav"]',
      title: "Delegated operations",
      description: "Access assigned properties, tenants, applications, maintenance tickets, and receipts within your granted permissions.",
    },
    {
      id: "manager-kpis",
      target: '[data-tour="kpi-cards"]',
      title: "Assigned portfolio KPIs",
      description: "Monitor assigned properties, active tenants, and either financials or open tasks based on your permissions.",
    },
    {
      id: "manager-attention",
      target: '[data-tour="needs-attention"]',
      title: "Action queue",
      description: "Stay on top of overdue rent, new applications, open maintenance, and landlord approval requests.",
    },
    {
      id: "manager-notifs",
      target: '[data-tour="notifications"]',
      title: "Stay updated",
      description: "See approvals, tenant messages, and payment updates in real time.",
    },
  ],
};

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

