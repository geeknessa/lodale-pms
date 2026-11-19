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
      description: "Manage Properties, Tenants, Applications, Maintenance, Finance, and Managers from here.",
    },
    {
      id: "landlord-action",
      target: '[data-tour="primary-action"]',
      title: "Quick primary action",
      description: "Publish a new property, invite a tenant, or generate an invoice right from the top bar.",
    },
    {
      id: "landlord-notifs",
      target: '[data-tour="notifications"]',
      title: "Live notifications",
      description: "Stay on top of new applications, rent receipts, and urgent maintenance issues.",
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
      description: "Access assigned properties, tenants, maintenance tickets, and receipts within your granted permissions.",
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

