export const DEFAULT_MANAGER_PERMISSIONS = [
  { key: "view_properties", label: "View assigned properties", group: "Properties", defaultOn: true },
  { key: "edit_properties", label: "Edit property details & units", group: "Properties", defaultOn: false },
  { key: "review_applications", label: "Review tenant applications & recommend", group: "Applications", defaultOn: true },
  { key: "manage_repairs", label: "Manage maintenance & repairs (within cost limit)", group: "Maintenance", defaultOn: true },
  { key: "manage_invoices", label: "Generate invoices & send rent reminders", group: "Finance", defaultOn: true },
  { key: "view_financials", label: "View rent collection & financial overview", group: "Finance", defaultOn: false },
  { key: "chat_tenants", label: "Message tenants on assigned properties", group: "Communication", defaultOn: true },
];

export function buildDefaultPermissionMap() {
  return DEFAULT_MANAGER_PERMISSIONS.reduce((acc, p) => {
    acc[p.key] = p.defaultOn;
    return acc;
  }, {});
}
