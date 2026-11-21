import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Lock, SearchX, ShieldCheck } from "lucide-react";
import { Badge, Button, Card, CardContent, errorMessage, Input, SkeletonCard } from "../components/ui";
import { Logo } from "../components/Logo";
import { apiClient } from "../lib/apiClient";
import { safeSetItem, safeSetJSON } from "../utils/safeStorage";
import { triggerToast } from "../context/ToastContext";

export default function AdminInvitePage() {
  const { token } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [invite, setInvite] = useState(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiClient(`/invites/admin/${encodeURIComponent(token)}`)
      .then((res) => {
        if (active) setInvite(res);
      })
      .catch((e) => {
        if (active) setInvite({ valid: false, error: errorMessage(e, "Admin invitation not found or expired.") });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleAccept = async (e) => {
    e.preventDefault();
    setErr("");
    if (password.length < 8) {
      setErr("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setErr("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiClient(`/invites/admin/${encodeURIComponent(token)}/accept`, {
        method: "POST",
        body: { password },
      });
      if (res?.token) {
        safeSetItem("session", "lodale_token", res.token);
        safeSetItem("session", "isAuthenticated", "true");
        safeSetItem("session", "adminAuthenticated", "true");
        safeSetItem("session", "userRole", "admin");
        safeSetItem("session", "primary_role", "admin");
        if (res.user?.id) safeSetItem("session", "db_user_id", String(res.user.id));
        safeSetJSON("session", "lodale_user", res.user);
      }
      triggerToast("Administrator account created.", "success");
      navigate("/admin/overview", { replace: true });
    } catch (eSubmit) {
      setErr(errorMessage(eSubmit, "Unable to complete administrator setup."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--lodale-sidebar-bg)] text-[var(--lodale-ink)] flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <Logo variant="white" />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/85">
            <Lock className="h-3.5 w-3.5 text-[var(--lodale-accent)]" aria-hidden="true" />
            Administrator Invitation
          </span>
        </div>

        {loading ? (
          <SkeletonCard />
        ) : !invite?.valid ? (
          <Card>
            <CardContent className="text-center space-y-3 py-8">
              <SearchX className="h-10 w-10 text-[var(--lodale-ink-muted)] mx-auto" />
              <h1 className="font-display text-xl font-bold">Invitation unavailable</h1>
              <p className="text-sm text-[var(--lodale-ink-muted)]">{invite?.error || "This link has expired."}</p>
              <Button variant="secondary" onClick={() => navigate("/login/admin")}>Go to Admin Sign In</Button>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="space-y-5 py-6">
              <div>
                <h1 className="font-display text-2xl font-bold">Activate Admin Account</h1>
                <p className="text-sm text-[var(--lodale-ink-muted)] mt-1">
                  Invited by {invite.inviterName}. No NIN is required for staff administrator accounts.
                </p>
              </div>

              <div className="rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-3 text-sm space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--lodale-ink-muted)]">Email</span>
                  <span className="font-medium">{invite.email}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--lodale-ink-muted)]">Role Level</span>
                  <Badge variant="info" className="capitalize">{invite.roleLevel} Admin</Badge>
                </div>
              </div>

              {err && (
                <div className="rounded-[12px] border border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)] p-3 text-xs text-[var(--lodale-danger)]">
                  {err}
                </div>
              )}

              <form onSubmit={handleAccept} className="space-y-4">
                <Input
                  id="admin-invite-password"
                  label="Create Password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                />
                <Input
                  id="admin-invite-confirm"
                  label="Confirm Password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
                <Button type="submit" loading={submitting} className="w-full">
                  <ShieldCheck className="h-4 w-4" /> Complete Admin Setup
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
