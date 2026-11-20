export function redirectPathForRole(primaryRole) {
  const r = String(primaryRole || "").toLowerCase();
  if (r === "admin") return "/admin/overview";
  if (r === "manager") return "/dashboard/manager";
  if (r === "landlord") return "/dashboard/landlord/home";
  return "/dashboard/tenant/home";
}

