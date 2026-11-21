import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, ExternalLink, LogOut, ShieldCheck } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Checkbox,
  errorMessage,
  formatNaira,
  SkeletonCard,
} from "../components/ui";
import { Logo } from "../components/Logo";
import { apiClient } from "../lib/apiClient";
import { useSignOut } from "../hooks/useSignOut";
import { safeGetItem, safeRemoveItem, safeSetItem, safeSetJSON } from "../utils/safeStorage";
import { triggerToast } from "../context/ToastContext";

export default function FeeDisclosurePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const signOut = useSignOut();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [err, setErr] = useState("");
  const [disclosure, setDisclosure] = useState({
    version: 1,
    feeBps: 300,
    feePercent: 3,
    feePercentLabel: "3%",
    exampleRentNaira: 1000000,
    exampleFeeNaira: 30000,
    exampleNetNaira: 970000,
  });

  const nextUrl = searchParams.get("next") || "/dashboard/landlord/home";
  const safeNextUrl =
    nextUrl.startsWith("/dashboard/landlord") || nextUrl.startsWith("/add-property")
      ? nextUrl
      : "/dashboard/landlord/home";

  const loadDisclosure = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const res = await apiClient("/fees/disclosure");
      if (res) {
        const bps = Number(res.feeBps ?? 300);
        const pct = Number((bps / 100).toFixed(bps % 100 === 0 ? 0 : 2));
        const exRent = Number(res.exampleRentNaira ?? 1000000);
        const exFee = Number(res.exampleFeeNaira ?? Math.round((exRent * bps) / 10000));
        setDisclosure({
          version: Number(res.version || 1),
          feeBps: bps,
          feePercent: pct,
          feePercentLabel: `${pct}%`,
          exampleRentNaira: exRent,
          exampleFeeNaira: exFee,
          exampleNetNaira: exRent - exFee,
          text: res.text,
          textHash: res.textHash,
        });
      }
    } catch (e) {
      setErr(errorMessage(e, "Unable to load fee disclosure."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDisclosure();
  }, [loadDisclosure]);

  const handleAccept = async () => {
    if (!accepted) return;
    setSubmitting(true);
    setErr("");
    try {
      const res = await apiClient("/fees/disclosure/accept", {
        method: "POST",
        body: {
          version: disclosure.version,
          accepted: true,
        },
      });
      safeRemoveItem("session", "lodale_fee_ack_required");
      safeSetItem("session", "lodale_fee_ack_version", String(res?.version || disclosure.version));
      let storedUser = null;
      try {
        const raw = safeGetItem("session", "lodale_user");
        storedUser = raw ? JSON.parse(raw) : null;
      } catch {
        storedUser = null;
      }
      if (storedUser && typeof storedUser === "object") {
        const updated = {
          ...storedUser,
          feeAckRequired: false,
          feeSettingsVersion: Number(res?.version || disclosure.version),
        };
        safeSetJSON("session", "lodale_user", updated);
        safeSetJSON("session", "currentUserProfile", updated);
      }
      triggerToast("Platform fee disclosure accepted.", "success");
      navigate(safeNextUrl, { replace: true });
    } catch (e) {
      if (e?.code === "FEE_VERSION_MISMATCH") {
        await loadDisclosure();
        setAccepted(false);
        setErr("The fee schedule was updated. Please review the latest terms and accept again.");
      } else {
        setErr(errorMessage(e, "Could not record your acceptance. Please try again."));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="fee-disclosure-page"
      className="min-h-screen bg-[var(--lodale-bg)] text-[var(--lodale-ink)] flex flex-col justify-between p-6 sm:p-10"
    >
      <header className="max-w-2xl w-full mx-auto flex items-center justify-between">
        <Logo />
        <Badge variant="info">
          <ShieldCheck className="h-3.5 w-3.5" />
          Schedule v{disclosure.version}
        </Badge>
      </header>

      <main className="max-w-2xl w-full mx-auto my-8">
        {loading ? (
          <SkeletonCard />
        ) : (
          <Card>
            <CardContent className="space-y-6 p-6 sm:p-8">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="verified">Landlord Platform Terms</Badge>
                  <Badge variant="warning">Pending legal review</Badge>
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--lodale-ink)]">
                  Before you continue: Lodale fees
                </h1>
                <p className="text-sm text-[var(--lodale-ink-muted)]">
                  Please review and accept our platform fee and payment terms for this sign-in session.
                </p>
              </div>

              {err && (
                <div className="flex items-start gap-2 rounded-[12px] border border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)] p-3.5 text-xs text-[var(--lodale-danger)]">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{err}</span>
                </div>
              )}

              <div className="space-y-4 rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-5 text-sm leading-relaxed">
                <p className="font-semibold text-[var(--lodale-ink)]" data-testid="fee-disclosure-statement">
                  Lodale deducts a {disclosure.feePercentLabel} platform fee from every rent payment collected through Lodale before payout to your bank account.
                </p>

                <div
                  data-testid="fee-disclosure-example"
                  className="rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-4 space-y-2"
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)]">
                    Numeric Example
                  </p>
                  <p className="text-sm text-[var(--lodale-ink)]">
                    Example: on a rent payment of{" "}
                    <strong className="tabular-nums">{formatNaira(disclosure.exampleRentNaira)}</strong>, the Lodale fee is{" "}
                    <strong className="tabular-nums text-[var(--lodale-warning)]">
                      {formatNaira(disclosure.exampleFeeNaira)}
                    </strong>{" "}
                    and you receive{" "}
                    <strong className="tabular-nums text-[var(--lodale-success)]">
                      {formatNaira(disclosure.exampleNetNaira)}
                    </strong>
                    .
                  </p>
                </div>

                <p className="text-[var(--lodale-ink)]" data-testid="fee-disclosure-exclusivity">
                  All rent and tenancy fees for tenancies on Lodale must be paid through Lodale. Please do not collect rent or tenancy fees outside the platform.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
                <Link
                  to="/explore#how-it-works"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[var(--lodale-primary)] hover:underline"
                >
                  <span>Read full Terms of Service</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
                <span className="text-[var(--lodale-border)]">·</span>
                <span className="text-[var(--lodale-ink-muted)]">
                  View my fee details in <strong>Settings &gt; Fees and payouts</strong> after continuing
                </span>
              </div>

              <div className="rounded-[14px] border border-[var(--lodale-border)] p-4">
                <Checkbox
                  id="fee-disclosure-accept-checkbox"
                  checked={accepted}
                  onChange={() => setAccepted((prev) => !prev)}
                  label={`I understand and accept the ${disclosure.feePercentLabel} fee and that all tenancy payments are made through Lodale.`}
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={signOut}
                  data-testid="fee-disclosure-signout"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </Button>

                <Button
                  type="button"
                  disabled={!accepted}
                  loading={submitting}
                  onClick={handleAccept}
                  data-testid="fee-disclosure-accept-btn"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Accept and continue
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </main>

      <footer className="max-w-2xl w-full mx-auto text-center text-xs text-[var(--lodale-ink-muted)]">
        Every acceptance is recorded with your session, timestamp, and fee schedule version (v{disclosure.version}).
      </footer>
    </div>
  );
}
