import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, Eye, EyeOff } from "lucide-react";
import { Button, Card, CardContent, errorMessage, Input, PreviewTag } from "../components/ui";
import { Logo } from "../components/Logo";
import { completePasswordReset } from "../services/mock/authRecoveryMock";
import { triggerToast } from "../context/ToastContext";

export default function ResetPassword() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "demo";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const rules = useMemo(
    () => [
      { label: "At least 8 characters", ok: password.length >= 8 },
      { label: "One uppercase letter", ok: /[A-Z]/.test(password) },
      { label: "One number", ok: /\d/.test(password) },
    ],
    [password]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!rules.every((r) => r.ok)) {
      setErr("Password does not meet all security requirements.");
      return;
    }
    if (password !== confirm) {
      setErr("Passwords do not match.");
      return;
    }
    setLoading(true);
    setErr("");
    try {
      await completePasswordReset({ token, newPassword: password });
      triggerToast("Password updated. Please sign in.", "success");
      navigate("/login");
    } catch (eReset) {
      setErr(errorMessage(eReset, "Unable to reset password."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--lodale-bg)] text-[var(--lodale-ink)] grid grid-cols-1 lg:grid-cols-12">
      <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-[var(--lodale-sidebar-bg)] text-[var(--lodale-sidebar-ink)] p-10">
        <Logo />
        <div className="space-y-3 max-w-md">
          <h2 className="font-display text-3xl font-bold text-white">Choose a new password</h2>
          <p className="text-sm text-white/75">Use a strong, unique password to protect your Lodale account.</p>
        </div>
        <p className="text-xs text-white/60">© {new Date().getFullYear()} Lodale Nigeria</p>
      </aside>

      <main className="lg:col-span-7 flex flex-col justify-center p-6 sm:p-10">
        <div className="w-full max-w-md mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <div className="lg:hidden"><Logo /></div>
            <PreviewTag />
          </div>

          <Card>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <h1 className="font-display text-2xl font-bold">Reset password</h1>

                <div className="relative">
                  <Input
                    id="rp-pw"
                    label="New Password"
                    type={showPw ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((s) => !s)}
                    aria-label={showPw ? "Hide password" : "Show password"}
                    className="absolute right-3 top-8 text-[var(--lodale-ink-muted)] cursor-pointer"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                <Input
                  id="rp-confirm"
                  label="Confirm Password"
                  type={showPw ? "text" : "password"}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  error={err}
                />

                <ul className="space-y-1 text-xs">
                  {rules.map((r) => (
                    <li key={r.label} className={`flex items-center gap-1.5 ${r.ok ? "text-[var(--lodale-success)]" : "text-[var(--lodale-ink-muted)]"}`}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> {r.label}
                    </li>
                  ))}
                </ul>

                <Button type="submit" loading={loading} className="w-full">
                  Reset Password
                </Button>
                <div className="text-center">
                  <Link to="/login" className="text-xs text-[var(--lodale-primary)] hover:underline">Back to sign in</Link>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
