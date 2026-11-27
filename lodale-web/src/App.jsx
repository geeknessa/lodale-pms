import React, { useEffect, Suspense, lazy } from "react";
import { ThemeProvider } from "./context/ThemeContext";
import { ToastProvider } from "./context/ToastContext";
import { ActingForProvider } from "./context/ActingForContext";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import PageLoader from "./components/PageLoader";
import RequireRole from "./components/RequireRole";
import DashboardLayout from "./layouts/DashboardLayout";
import LiveServerGate from "./components/LiveServerGate";
import { checkStorageVersion } from "./lib/resetApp";

const GuestDashboard = lazy(() => import("./pages/GuestDashboard"));
const Login = lazy(() => import("./pages/Login"));
const ResetPage = lazy(() => import("./pages/ResetPage"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const SignUp = lazy(() => import("./pages/SignUp"));
const Application = lazy(() => import("./pages/Application"));
const AccessDenied = lazy(() => import("./pages/AccessDenied"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));
const AdminOverview = lazy(() => import("./pages/AdminDashboard/AdminOverview"));
const AdminUsers = lazy(() => import("./pages/AdminDashboard/AdminUsers"));
const AdminListings = lazy(() => import("./pages/AdminDashboard/AdminListings"));
const AdminReviews = lazy(() => import("./pages/AdminDashboard/AdminReviews"));
const AdminSupportChat = lazy(() => import("./pages/AdminDashboard/AdminSupportChat"));
const AdminPayments = lazy(() => import("./pages/AdminDashboard/AdminPayments"));
const AdminAuditLog = lazy(() => import("./pages/AdminDashboard/AdminAuditLog"));
const AdminSettings = lazy(() => import("./pages/AdminDashboard/AdminSettings"));
const AdminProfile = lazy(() => import("./pages/AdminDashboard/AdminProfile"));
const LandlordHome = lazy(() => import("./pages/LandlordDashboard/LandlordHome"));
const LandlordProperties = lazy(() => import("./pages/LandlordDashboard/LandlordProperties"));
const LandlordPropertyDetail = lazy(() => import("./pages/LandlordDashboard/PropertyDetailPage"));
const LandlordTenants = lazy(() => import("./pages/LandlordDashboard/Tenants"));
const LandlordApplications = lazy(() => import("./pages/LandlordDashboard/components/LandlordApplications"));
const LandlordMaintenance = lazy(() => import("./pages/LandlordDashboard/components/LandlordMaintenance"));
const LandlordChat = lazy(() => import("./pages/LandlordDashboard/components/Landllordchat"));
const LandlordSettings = lazy(() => import("./pages/LandlordDashboard/Settings"));
const LandlordPerformance = lazy(() => import("./pages/LandlordDashboard/PerformanceOverview"));
const LandlordReceipts = lazy(() => import("./pages/LandlordDashboard/ReceiptsPage"));
const LandlordDocuments = lazy(() => import("./pages/LandlordDashboard/DocumentsPage"));
const LandlordManagers = lazy(() => import("./pages/LandlordDashboard/ManagersPage"));
const LandlordManagerDetail = lazy(() => import("./pages/LandlordDashboard/ManagerDetailPage"));
const LandlordProfile = lazy(() => import("./pages/LandlordDashboard/ProfilePage"));
const LandlordPublicProfile = lazy(() => import("./pages/LandlordPublicProfile"));
const VerifyReceiptPage = lazy(() => import("./pages/VerifyReceiptPage"));
const InvitePage = lazy(() => import("./pages/InvitePage"));
const AdminInvitePage = lazy(() => import("./pages/AdminInvitePage"));
const PaymentCallbackPage = lazy(() => import("./pages/PaymentCallbackPage"));
import TenantHome from "./pages/TenantDashboard/TenantHome";
import TenantSearch from "./pages/TenantDashboard/TenantSearch";
import TenantApplications from "./pages/TenantDashboard/TenantApplications";
const TenantOfferPage = lazy(() => import("./pages/TenantDashboard/TenantOfferPage"));
const GuarantorPage = lazy(() => import("./pages/GuarantorPage"));
import TenantDocuments from "./pages/TenantDashboard/TenantDocuments";
import TenantMaintenance from "./pages/TenantDashboard/TenantMaintenance";
import TenantChat from "./pages/TenantDashboard/TenantChat";
import TenantReceipts from "./pages/TenantDashboard/TenantReceipts";
import TenantSettings from "./pages/TenantDashboard/TenantSettings";
import TenantProfile from "./pages/TenantDashboard/TenantProfile";
const ManagerHome = lazy(() => import("./pages/ManagerDashboard/ManagerHome"));
const ManagerFinanceOverview = lazy(() => import("./pages/ManagerDashboard/ManagerFinanceOverview"));
const ManagerSettings = lazy(() => import("./pages/ManagerDashboard/ManagerSettings"));
const ManagerProfile = lazy(() => import("./pages/ManagerDashboard/ManagerProfile"));
const NotificationsPage = lazy(() => import("./pages/shared/NotificationsPage"));
const LeasePrintPage = lazy(() => import("./pages/documents/LeasePrintPage"));
const ReceiptPrintPage = lazy(() => import("./pages/documents/ReceiptPrintPage"));
const FeeDisclosurePage = lazy(() => import("./pages/FeeDisclosurePage"));

const PropertyForm = lazy(() => import("./components/PropertyForm"));
const ListingDetailView = lazy(() => import("./components/PropertyView").then(m => ({ default: m.ListingDetailView })));
const DevUiGallery = import.meta.env.DEV ? lazy(() => import("./pages/DevUiGallery")) : null;
import { AlertTriangle } from "lucide-react";


class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught rendering failure:", error, errorInfo);
    const msg = String(error?.message || "");
    if (
      typeof navigator !== "undefined" &&
      navigator.onLine !== false &&
      /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk/i.test(msg)
    ) {
      try {
        const key = "lodale_chunk_reload";
        const prev = sessionStorage.getItem(key);
        if (prev !== window.location.pathname) {
          sessionStorage.setItem(key, window.location.pathname);
          window.location.reload();
        }
      } catch {
        // ignore storage errors
      }
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#263b33] text-white flex flex-col items-center justify-center p-6 text-center font-sans">
          <div className="max-w-md space-y-6">
            <div className="text-5xl text-amber-500 flex justify-center">
              <AlertTriangle className="h-16 w-16" />
            </div>
            <h1 className="font-display text-3xl font-normal text-white">
              Something went wrong
            </h1>
            <p className="text-[14px] text-cream-100/75 leading-relaxed">
              We're sorry, but we've run into an issue on our end.
              Don't worry, your data is safe. Please reload the page to continue.
            </p>

            <div className="flex flex-wrap gap-3 justify-center pt-2">
              <button
                onClick={() => window.location.reload()}
                className="bg-[#E5C583] hover:bg-[#D8B672] text-[#263b33] font-bold px-5 py-2.5 rounded-xl text-[13px] cursor-pointer transition-colors outline-none"
              >
                Reload Page
              </button>
              <button
                onClick={() => (window.location.href = "/login")}
                className="bg-[#182C23] hover:bg-[#1D3329] border border-[#3f3f46] text-white font-bold px-5 py-2.5 rounded-xl text-[13px] cursor-pointer transition-colors outline-none"
              >
                Go to Sign In
              </button>
              <button
                onClick={() => (window.location.href = "/explore")}
                className="bg-black/30 hover:bg-black/50 border border-white/10 text-white/80 hover:text-white font-bold px-5 py-2.5 rounded-xl text-[13px] cursor-pointer transition-colors outline-none"
              >
                Explore Listings
              </button>
            </div>

            {this.state.error && (
              <div className="mt-4 p-3.5 bg-black/50 border border-red-500/30 rounded-xl text-left text-xs font-mono text-rose-300 max-h-40 overflow-auto">
                <p className="font-bold text-rose-400 mb-1">{this.state.error.message || String(this.state.error)}</p>
                <pre className="text-[10px] opacity-75 whitespace-pre-wrap">{this.state.error.stack}</pre>
              </div>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}

// Role protection handled by shared <RequireRole roles={[...]} /> component

export default function App() {
  useEffect(() => {
    checkStorageVersion();

    // Thoroughly purge unauthorized mock, demo, and test data keys from browser storage
    const unauthorizedStorageKeys = [
      "properties",
      "landlordProperties",
      "propertyTenants",
      "lodale_invited_tenants",
      "savedProperties",
      "lastVisitedListings",
      "pendingQuickApplyPropertyId",
      "propertyApplications",
      "tenantRequests",
      "sentInvoiceAppIds",
      "paidProofAppIds",
      "verifiedPaidAppIds",
      "sentLeaseAppIds",
      "signedLeaseAppIds",
      "leasedAppIds",
      "withdrawnTenantAppIds",
      "landlordNotifications",
      "dismissedLandlordMessages",
      "lodale_props_purged_v1"
    ];

    unauthorizedStorageKeys.forEach((key) => {
      try {
        localStorage.removeItem(key);
      } catch { }
    });

    // Remove legacy test user artifacts from localStorage
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (
          k &&
          (k.startsWith("moveInRules_") ||
            k.toLowerCase().includes("audit") ||
            k.toLowerCase().includes("testtenant"))
        ) {
          localStorage.removeItem(k);
        }
      }
    } catch { }

    // Clean sessionStorage mock caches while preserving auth credentials
    try {
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const k = sessionStorage.key(i);
        if (
          k &&
          (k.startsWith("landlord_properties_") ||
            k === "properties" ||
            k === "landlordProperties" ||
            k === "all_properties")
        ) {
          sessionStorage.removeItem(k);
        }
      }
    } catch { }
  }, []);

  return (
    <ToastProvider>
      <ThemeProvider>
        <ActingForProvider>
          <BrowserRouter>
            <ErrorBoundary>
              <LiveServerGate>
                <ScrollToTop />
                <Suspense fallback={<PageLoader />}>
                  <Routes>
                    <Route path="/" element={<Navigate to="/explore" replace />} />
                    <Route path="/explore" element={<GuestDashboard />} />
                    <Route path="/listings/:id" element={<ListingDetailView />} />
                    <Route path="/how-it-works" element={<Navigate to="/explore#how-it-works" replace />} />
                    <Route path="/about" element={<Navigate to="/explore" replace />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/reset" element={<ResetPage />} />
                    <Route path="/forgot-password" element={<ForgotPassword />} />
                    <Route path="/reset-password" element={<ResetPassword />} />
                    <Route path="/signup" element={<SignUp />} />
                    <Route path="/verify" element={<Navigate to="/signup" replace />} />
                    <Route path="/verify/:code" element={<VerifyReceiptPage />} />
                    <Route path="/invite/admin/:token" element={<AdminInvitePage />} />
                    <Route path="/invite/:token" element={<InvitePage />} />
                    <Route path="/payments/callback" element={<PaymentCallbackPage />} />
                    <Route path="/guarantor/:token" element={<GuarantorPage />} />
                    <Route path="/documents/lease/:id/print" element={<LeasePrintPage />} />
                    <Route path="/documents/receipt/:id/print" element={<ReceiptPrintPage />} />
                    <Route path="/login/admin" element={<Login />} />
                    <Route path="/admin/login" element={<Navigate to="/login/admin" replace />} />
                    <Route path="/access-denied" element={<AccessDenied />} />
                    <Route
                      path="/fee-disclosure"
                      element={
                        <RequireRole roles={["landlord", "admin"]}>
                          <FeeDisclosurePage />
                        </RequireRole>
                      }
                    />
                    {import.meta.env.DEV && DevUiGallery && (
                      <Route path="/dev/ui" element={<DevUiGallery />} />
                    )}

                    {/* Protected Routes */}
                    <Route
                      path="/admin"
                      element={
                        <RequireRole roles={["admin"]}>
                          <DashboardLayout role="admin" />
                        </RequireRole>
                      }
                    >
                      <Route index element={<Navigate to="overview" replace />} />
                      <Route path="dashboard" element={<Navigate to="/admin/overview" replace />} />
                      <Route path="overview" element={<AdminOverview />} />
                      <Route path="users" element={<AdminUsers />} />
                      <Route path="listings" element={<AdminListings />} />
                      <Route path="requests" element={<Navigate to="/admin/listings?tab=flagged" replace />} />
                      <Route path="reviews" element={<AdminReviews />} />
                      <Route path="support" element={<AdminSupportChat />} />
                      <Route path="recycle-bin" element={<Navigate to="/admin/platform-settings?tab=recycle-bin" replace />} />
                      <Route path="payments" element={<AdminPayments />} />
                      <Route path="audit" element={<AdminAuditLog />} />
                      <Route path="audit-log" element={<AdminAuditLog />} />
                      <Route path="platform-settings" element={<AdminSettings />} />
                      <Route path="settings" element={<AdminSettings />} />
                      <Route path="profile" element={<AdminProfile />} />
                      <Route path="notifications" element={<NotificationsPage />} />
                      <Route path="*" element={<Navigate to="overview" replace />} />
                    </Route>
                    <Route path="/dashboard/admin" element={<Navigate to="/admin/overview" replace />} />
                    <Route
                      path="/apply/:listingId"
                      element={
                        <RequireRole roles={["tenant", "admin"]}>
                          <Application />
                        </RequireRole>
                      }
                    />
                    <Route
                      path="/add-property"
                      element={
                        <RequireRole roles={["landlord", "admin"]}>
                          <PropertyForm isStandalone={true} />
                        </RequireRole>
                      }
                    />
                    <Route
                      path="/dashboard/landlord"
                      element={
                        <RequireRole roles={["landlord", "admin"]}>
                          <DashboardLayout role="landlord" />
                        </RequireRole>
                      }
                    >
                      <Route index element={<Navigate to="home" replace />} />
                      <Route path="home" element={<LandlordHome />} />
                      <Route path="properties" element={<LandlordProperties />} />
                      <Route path="tenants" element={<LandlordTenants />} />
                      <Route path="applications" element={<LandlordApplications />} />
                      <Route path="maintenance" element={<LandlordMaintenance />} />
                      <Route path="chat" element={<LandlordChat />} />
                      <Route path="settings" element={<LandlordSettings />} />
                      <Route path="finance/overview" element={<LandlordPerformance />} />
                      <Route path="finance/performance" element={<LandlordPerformance />} />
                      <Route path="finance/receipts" element={<LandlordReceipts />} />
                      <Route path="documents" element={<LandlordDocuments />} />
                      <Route path="managers" element={<LandlordManagers />} />
                      <Route path="managers/:id" element={<LandlordManagerDetail />} />
                      <Route path="profile" element={<LandlordProfile />} />
                      <Route path="add-property" element={<PropertyForm isStandalone={false} />} />
                      <Route path="properties/:id" element={<LandlordPropertyDetail />} />
                      <Route path="properties/:id/edit" element={<PropertyForm isStandalone={false} />} />
                      <Route path="notifications" element={<NotificationsPage />} />
                    </Route>
                    <Route
                      path="/dashboard/manager"
                      element={
                        <RequireRole roles={["manager", "admin"]}>
                          <DashboardLayout role="manager" />
                        </RequireRole>
                      }
                    >
                      <Route index element={<Navigate to="home" replace />} />
                      <Route path="home" element={<ManagerHome />} />
                      <Route path="properties" element={<LandlordProperties managerMode />} />
                      <Route path="properties/:id" element={<LandlordPropertyDetail managerMode />} />
                      <Route path="tenants" element={<LandlordTenants managerMode />} />
                      <Route path="applications" element={<LandlordApplications managerMode />} />
                      <Route path="maintenance" element={<LandlordMaintenance managerMode />} />
                      <Route path="finance/overview" element={<ManagerFinanceOverview />} />
                      <Route path="finance/performance" element={<ManagerFinanceOverview />} />
                      <Route path="finance/receipts" element={<LandlordReceipts managerMode />} />
                      <Route path="documents" element={<LandlordDocuments managerMode />} />
                      <Route path="chat" element={<LandlordChat managerMode />} />
                      <Route path="settings" element={<ManagerSettings />} />
                      <Route path="profile" element={<ManagerProfile />} />
                      <Route path="notifications" element={<NotificationsPage />} />
                      <Route path="*" element={<Navigate to="home" replace />} />
                    </Route>
                    <Route
                      path="/dashboard/tenant"
                      element={
                        <RequireRole roles={["tenant", "admin"]}>
                          <DashboardLayout role="tenant" />
                        </RequireRole>
                      }
                    >
                      <Route index element={<Navigate to="home" replace />} />
                      <Route path="home" element={<TenantHome />} />
                      <Route path="search" element={<TenantSearch />} />
                      <Route path="applications" element={<TenantApplications />} />
                      <Route path="applications/:id" element={<TenantOfferPage />} />
                      <Route path="landlord/:id" element={<LandlordPublicProfile />} />
                      <Route path="documents" element={<TenantDocuments />} />
                      <Route path="maintenance" element={<TenantMaintenance />} />
                      <Route path="chat" element={<TenantChat />} />
                      <Route path="receipts" element={<TenantReceipts />} />
                      <Route path="settings" element={<TenantSettings />} />
                      <Route path="profile" element={<TenantProfile />} />
                      <Route path="notifications" element={<NotificationsPage />} />
                      <Route path="*" element={<Navigate to="home" replace />} />
                    </Route>
                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </Suspense>
              </LiveServerGate>
            </ErrorBoundary>
          </BrowserRouter>
        </ActingForProvider>
      </ThemeProvider>
    </ToastProvider>
  );
}
