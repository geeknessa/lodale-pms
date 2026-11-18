import {
  Activity,
  BarChart3,
  Building2,
  ClipboardCheck,
  ClipboardList,
  FileText,
  FolderOpen,
  LayoutDashboard,
  MessageSquare,
  Receipt,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Trash2,
  User,
  UserCheck,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";

export const NAVIGATION_BY_ROLE = {
  landlord: [
    { id: "home", label: "Dashboard Home", to: "/dashboard/landlord/home", icon: LayoutDashboard },
    { id: "properties", label: "Properties", to: "/dashboard/landlord/properties", icon: Building2 },
    { id: "tenants", label: "Tenants", to: "/dashboard/landlord/tenants", icon: Users },
    { id: "applications", label: "Applications", to: "/dashboard/landlord/applications", icon: ClipboardList },
    { id: "maintenance", label: "Maintenance", to: "/dashboard/landlord/maintenance", icon: Wrench },
    {
      id: "finance",
      label: "Finance",
      icon: Wallet,
      children: [
        { id: "finance-overview", label: "Performance Overview", to: "/dashboard/landlord/finance/overview", icon: BarChart3 },
        { id: "finance-receipts", label: "Receipts", to: "/dashboard/landlord/finance/receipts", icon: Receipt },
      ],
    },
    { id: "documents", label: "Documents", to: "/dashboard/landlord/documents", icon: FolderOpen },
    { id: "managers", label: "Managers", to: "/dashboard/landlord/managers", icon: UserCheck },
    { id: "chat", label: "Chat", to: "/dashboard/landlord/chat", icon: MessageSquare },
    { id: "settings", label: "Settings", to: "/dashboard/landlord/settings", icon: Settings },
    { id: "profile", label: "Profile", to: "/dashboard/landlord/profile", icon: User },
  ],

  manager: [
    { id: "home", label: "Dashboard Home", to: "/dashboard/manager/home", icon: LayoutDashboard },
    { id: "properties", label: "Properties", to: "/dashboard/manager/properties", icon: Building2 },
    { id: "tenants", label: "Tenants", to: "/dashboard/manager/tenants", icon: Users },
    { id: "applications", label: "Applications", to: "/dashboard/manager/applications", icon: ClipboardList },
    { id: "maintenance", label: "Maintenance", to: "/dashboard/manager/maintenance", icon: Wrench },
    {
      id: "finance",
      label: "Finance",
      icon: Wallet,
      children: [
        { id: "finance-overview", label: "Performance Overview", to: "/dashboard/manager/finance/overview", icon: BarChart3 },
        { id: "finance-receipts", label: "Receipts", to: "/dashboard/manager/finance/receipts", icon: Receipt },
      ],
    },
    { id: "documents", label: "Documents", to: "/dashboard/manager/documents", icon: FolderOpen },
    { id: "chat", label: "Chat", to: "/dashboard/manager/chat", icon: MessageSquare },
    { id: "settings", label: "Settings", to: "/dashboard/manager/settings", icon: Settings },
    { id: "profile", label: "Profile", to: "/dashboard/manager/profile", icon: User },
  ],

  tenant: [
    { id: "home", label: "Dashboard", to: "/dashboard/tenant/home", icon: LayoutDashboard },
    { id: "search", label: "Search", to: "/dashboard/tenant/search", icon: Search },
    { id: "applications", label: "Applications", to: "/dashboard/tenant/applications", icon: ClipboardList },
    { id: "documents", label: "Documents", to: "/dashboard/tenant/documents", icon: FolderOpen },
    { id: "maintenance", label: "Maintenance", to: "/dashboard/tenant/maintenance", icon: Wrench },
    { id: "chat", label: "Chat", to: "/dashboard/tenant/chat", icon: MessageSquare },
    { id: "receipts", label: "Receipts", to: "/dashboard/tenant/receipts", icon: Receipt },
    { id: "settings", label: "Settings", to: "/dashboard/tenant/settings", icon: Settings },
    { id: "profile", label: "Profile", to: "/dashboard/tenant/profile", icon: User },
  ],

  admin: [
    { id: "overview", label: "Dashboard Overview", to: "/admin/overview", icon: LayoutDashboard },
    {
      id: "safety-group",
      label: "Safety and Management",
      icon: ShieldCheck,
      children: [
        { id: "users", label: "User Management", to: "/admin/users", icon: Users },
        { id: "verifications", label: "Verifications", to: "/admin/verifications", icon: ClipboardCheck },
        { id: "listings", label: "Listings", to: "/admin/listings", icon: Building2 },
        { id: "requests", label: "Property Requests", to: "/admin/requests", icon: FileText },
        { id: "reviews", label: "Review Moderation", to: "/admin/reviews", icon: ShieldAlert },
        { id: "support", label: "Support Messages", to: "/admin/support", icon: MessageSquare },
        { id: "recycle-bin", label: "Recycle Bin", to: "/admin/recycle-bin", icon: Trash2 },
      ],
    },
    {
      id: "business-group",
      label: "Business and System",
      icon: Activity,
      children: [
        { id: "payments", label: "Payments and Revenue", to: "/admin/payments", icon: Wallet },
        { id: "audit", label: "Audit Log", to: "/admin/audit", icon: FileText },
        { id: "platform-settings", label: "Platform Settings", to: "/admin/platform-settings", icon: Sliders },
      ],
    },
    { id: "profile", label: "My Profile", to: "/admin/profile", icon: User },
  ],
};

export const PRIMARY_ACTION_BY_ROLE = {
  landlord: { label: "Add New Property", to: "/dashboard/landlord/add-property" },
  tenant: { label: "Search Homes", to: "/dashboard/tenant/search" },
  manager: { label: "View Properties", to: "/dashboard/manager/properties" },
  admin: null,
};
