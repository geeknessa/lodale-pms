import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, ChevronDown, ChevronRight, Eye, EyeOff, Lock, ShieldAlert, Sparkles } from "lucide-react";
import { Button, Card, CardContent, errorMessage, Input, Modal } from "../components/ui";
import { Logo } from "../components/Logo";
import AuthShowcase from "../components/AuthShowcase";
import { authService } from "../services/authService";
import { userService } from "../services/userService";
import { IS_MOCK_MODE } from "../lib/mode";
import { safeSetItem, safeSetJSON } from "../utils/safeStorage";
import { redirectPathForRole } from "../utils/roleRedirect";
import { triggerToast } from "../context/ToastContext";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const isAdminLogin =
    location.pathname.startsWith("/login/admin") ||
    location.pathname.startsWith("/admin/login");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [inlineError, setInlineError] = useState("");

  const [restorationFeeInfo, setRestorationFeeInfo] = useState(null);
  const [isPayingFee, setIsPayingFee] = useState(false);
  const [demoPanelOpen, setDemoPanelOpen] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState([]);

  useEffect(() => {
    if (!IS_MOCK_MODE) return;
    let active = true;
    import("../lib/demoStore")
      .then((mod) => {
        if (active && Array.isArray(mod.DEMO_ACCOUNTS)) {
          setDemoAccounts(mod.DEMO_ACCOUNTS);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const persistSession = (res) => {
    const u = res?.user || {};
    const primaryRole = String(u.primary_role || u.role || (isAdminLogin ? "admin" : "tenant")).toLowerCase();
    const fullName = `${u.first_name || ""} ${u.last_name || ""}`.trim() || "User";

    safeSetItem("session", "isAuthenticated", "true");
    if (primaryRole === "admin") {
      safeSetItem("session", "adminAuthenticated", "true");
    }
    safeSetItem("session", "userRole", primaryRole);
    safeSetItem("session", "primary_role", primaryRole);
    safeSetItem("session", "lastLoggedInEmail", u.email || email.trim().toLowerCase());
    safeSetItem("session", "username", fullName);
    if (u.id) safeSetItem("session", "db_user_id", String(u.id));
    if (u.id_verification_status) safeSetItem("session", "id_verification_status", u.id_verification_status);
    safeSetJSON("session", "lodale_user", u);
    safeSetJSON("session", "currentUserProfile", u);

    if (primaryRole === "landlord" && (res?.feeAckRequired !== false && u?.feeAckRequired !== false)) {
      safeSetItem("session", "lodale_fee_ack_required", "true");
    } else {
      safeSetItem("session", "lodale_fee_ack_required", "false");
    }

    return primaryRole;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setInlineError("Enter both your email and password.");
      return;
    }
    setLoading(true);
    setInlineError("");

    try {
      const res = await authService.signIn({
        email: email.trim().toLowerCase(),
        password,
        portal: isAdminLogin ? "admin" : "public",
      });

      if (res?.user) {
        const role = persistSession(res);
        if (role === "landlord") {
          navigate("/fee-disclosure", { replace: true });
          return;
        }
        navigate(redirectPathForRole(role), { replace: true });
        return;
      }
      setInlineError("Invalid email or password.");
    } catch (apiErr) {
      if (apiErr?.response?.data?.requiresRestorationFee || apiErr?.requiresRestorationFee) {
        const d = apiErr.response?.data || apiErr;
        setRestorationFeeInfo({
          feeAmount: d.restorationFeeAmount || 5000,
          user: d.user,
          token: d.token,
        });
        return;
      }
      setInlineError(errorMessage(apiErr, "Unable to sign in. Check your email and password."));
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (account) => {
    const demoPass = "Demo@1234";
    setEmail(account.email);
    setPassword(demoPass);
    setLoading(true);
    setInlineError("");
    try {
      const res = await authService.signIn({
        email: account.email,
        password: demoPass,
      });
      if (res?.user) {
        const role = persistSession(res);
        if (role === "landlord") {
          navigate("/fee-disclosure", { replace: true });
          return;
        }
        navigate(redirectPathForRole(role), { replace: true });
        return;
      }
      setInlineError("Unable to sign in with demo account.");
    } catch (apiErr) {
      setInlineError(errorMessage(apiErr, "Unable to sign in with demo account."));
    } finally {
      setLoading(false);
    }
  };

  const handlePayRestorationFee = async () => {
    if (!restorationFeeInfo) return;
    setIsPayingFee(true);
    try {
      if (restorationFeeInfo.token) {
        safeSetItem("session", "lodale_token", restorationFeeInfo.token);
      }
      await userService.payRestorationFee(`GATEWAY-REF-${Date.now()}`);
      triggerToast("Restoration fee paid! Account reactivated.", "success");
      const role = persistSession({ user: restorationFeeInfo.user });
      setRestorationFeeInfo(null);
      navigate(redirectPathForRole(role), { replace: true });
    } catch (err) {
      setInlineError(errorMessage(err, "Failed to process restoration fee payment."));
      setRestorationFeeInfo(null);
    } finally {
      setIsPayingFee(false);
    }
  };

  if (isAdminLogin) {
    return (
      <div className="min-h-screen bg-[var(--lodale-sidebar-bg)] text-[var(--lodale-ink)] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md space-y-6">
          <div className="flex flex-col items-center gap-2 text-center">
            <Logo variant="white" />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/85">
              <Lock className="h-3.5 w-3.5 text-[var(--lodale-accent)]" aria-hidden="true" />
              Operations Console
            </span>
          </div>

          <Card>
            <CardContent className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold">Admin Sign In</h1>
                <p className="text-sm text-[var(--lodale-ink-muted)] mt-1">
                  Sign in with your administrator credentials.
                </p>
              </div>

              {inlineError && (
                <div className="flex items-start gap-2 rounded-[12px] border border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)] p-3 text-xs text-[var(--lodale-danger)]">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{inlineError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                  id="login-email"
                  label="Administrator Email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@lodale.com"
                  autoComplete="email"
                />

                <div className="relative">
                  <Input
                    id="login-password"
                    label="Password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-8 text-[var(--lodale-ink-muted)] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                <Button type="submit" loading={loading} className="w-full">
                  Sign In to Console
                </Button>
              </form>
            </CardContent>
          </Card>

          {IS_MOCK_MODE && demoAccounts.length > 0 && (
            <div className="flex justify-center">
              <Button
                variant="secondary"
                size="sm"
                loading={loading}
                onClick={() => {
                  const adminAcc = demoAccounts.find((a) => a.role === "admin");
                  if (adminAcc) handleDemoLogin(adminAcc);
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Demo Admin Sign In
              </Button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--lodale-bg)] text-[var(--lodale-ink)] grid grid-cols-1 lg:grid-cols-12">
      <AuthShowcase
        headline="Welcome back to Lodale."
        subtitle="Manage properties, rent receipts, maintenance requests, and leases in one place."
      />

      {/* Right Login Panel */}
      <main className="lg:col-span-7 flex flex-col justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-md mx-auto space-y-5">
          <Card>
            <CardContent className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold">Sign in</h1>
                <p className="text-sm text-[var(--lodale-ink-muted)] mt-1">
                  Enter your email and password to continue.
                </p>
              </div>

              {inlineError && (
                <div className="flex items-start gap-2 rounded-[12px] border border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)] p-3 text-xs text-[var(--lodale-danger)]">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{inlineError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                  id="login-email"
                  label="Email Address"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                />

                <div className="relative">
                  <Input
                    id="login-password"
                    label="Password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-8 text-[var(--lodale-ink-muted)] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                <div className="flex justify-end">
                  <Link to="/forgot-password" className="text-xs font-semibold text-[var(--lodale-primary)] hover:underline">
                    Forgot password?
                  </Link>
                </div>

                <Button type="submit" loading={loading} className="w-full">
                  Sign In
                </Button>
              </form>
            </CardContent>
          </Card>

          <p className="text-center text-xs text-[var(--lodale-ink-muted)]">
            New to Lodale?{" "}
            <Link to="/signup" className="font-semibold text-[var(--lodale-primary)] hover:underline">
              Create account
            </Link>
          </p>

          {IS_MOCK_MODE && demoAccounts.length > 0 && (
            <div className="rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] overflow-hidden">
              <button
                type="button"
                onClick={() => setDemoPanelOpen((o) => !o)}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--lodale-primary)]" />
                  <span>Demo accounts</span>
                </span>
                {demoPanelOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
              {demoPanelOpen && (
                <div className="border-t border-[var(--lodale-border)] p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {demoAccounts.map((acc) => (
                    <button
                      key={acc.key}
                      type="button"
                      disabled={loading}
                      onClick={() => handleDemoLogin(acc)}
                      className="rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] px-3 py-2 text-left hover:border-[var(--lodale-primary)] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <p className="text-xs font-semibold text-[var(--lodale-ink)]">{acc.label}</p>
                      <p className="text-[11px] text-[var(--lodale-ink-muted)] truncate">{acc.subtitle}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Account Restoration Fee Modal */}
      <Modal
        isOpen={Boolean(restorationFeeInfo)}
        onClose={() => setRestorationFeeInfo(null)}
        title="Account Restoration Required"
        description="An admin approved your restoration request."
        footer={
          <>
            <Button variant="secondary" onClick={() => setRestorationFeeInfo(null)}>Cancel</Button>
            <Button loading={isPayingFee} onClick={handlePayRestorationFee}>
              Pay ₦{Number(restorationFeeInfo?.feeAmount || 5000).toLocaleString()} &amp; Reactivate
            </Button>
          </>
        }
      >
        <div className="flex items-start gap-3 text-sm text-[var(--lodale-ink)]">
          <ShieldAlert className="h-5 w-5 text-[var(--lodale-warning)] shrink-0 mt-0.5" />
          <p>
            To reactivate access, settle the restoration fee of{" "}
            <strong>₦{Number(restorationFeeInfo?.feeAmount || 5000).toLocaleString()}</strong>.
          </p>
        </div>
      </Modal>
    </div>
  );
}
