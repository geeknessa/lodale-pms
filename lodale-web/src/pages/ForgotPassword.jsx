import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, MailCheck } from "lucide-react";
import { Button, Card, CardContent, errorMessage, Input, PreviewTag } from "../components/ui";
import { Logo } from "../components/Logo";
import { requestPasswordReset } from "../services/mock/authRecoveryMock";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim()) {
      setErr("Enter your account email address.");
      return;
    }
    setLoading(true);
    setErr("");
    try {
      await requestPasswordReset(email.trim());
      setSent(true);
    } catch (eSubmit) {
      setErr(errorMessage(eSubmit, "Unable to send reset instructions."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--lodale-bg)] text-[var(--lodale-ink)] grid grid-cols-1 lg:grid-cols-12">
      <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-[var(--lodale-sidebar-bg)] text-[var(--lodale-sidebar-ink)] p-10">
        <Logo />
        <div className="space-y-3 max-w-md">
          <h2 className="font-display text-3xl font-bold text-white">Account recovery</h2>
          <p className="text-sm text-white/75">
            Reset your Lodale password securely and get back to your properties and tenancies.
          </p>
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
            <CardContent className="space-y-5">
              {sent ? (
                <div className="text-center space-y-4 py-4">
                  <MailCheck className="h-10 w-10 text-[var(--lodale-primary)] mx-auto" />
                  <h1 className="font-display text-2xl font-bold">Check your email</h1>
                  <p className="text-sm text-[var(--lodale-ink-muted)]">
                    If an account exists for <strong>{email}</strong>, we sent a password reset link.
                  </p>
                  <div className="pt-2 flex flex-col gap-2">
                    <Link to="/reset-password?token=demo" className="text-sm font-semibold text-[var(--lodale-primary)] hover:underline">
                      Open reset password screen
                    </Link>
                    <Link to="/login" className="text-xs text-[var(--lodale-ink-muted)] hover:underline">
                      Back to sign in
                    </Link>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <h1 className="font-display text-2xl font-bold">Forgot password</h1>
                    <p className="text-sm text-[var(--lodale-ink-muted)] mt-1">
                      Enter your email and we will send recovery instructions.
                    </p>
                  </div>
                  <Input
                    id="fp-email"
                    label="Email Address"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    error={err}
                    placeholder="you@example.com"
                  />
                  <Button type="submit" loading={loading} className="w-full">
                    Send Reset Link
                  </Button>
                  <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--lodale-primary)] hover:underline">
                    <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
                  </Link>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
