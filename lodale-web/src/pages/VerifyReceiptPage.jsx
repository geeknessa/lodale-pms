import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, SearchX } from "lucide-react";
import { Card, CardContent, formatDate, formatNaira, PreviewTag, SkeletonCard } from "../components/ui";
import { verifyReceiptCode } from "../services/mock/receiptVerificationMock";
import { getDemoStore } from "../lib/demoStore";

export default function VerifyReceiptPage() {
  const { code } = useParams();
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState({ found: false, receipt: null, lease: null });

  useEffect(() => {
    let active = true;
    setLoading(true);
    verifyReceiptCode(code)
      .then((res) => {
        if (!active) return;
        if (res?.found && res?.receipt) {
          setResult({ found: true, receipt: res.receipt, lease: null });
          return;
        }
        const store = getDemoStore();
        const target = String(code || "").trim().toLowerCase();
        const leaseMatch = (store?.leases || []).find((l) => {
          const vCode = String(l.verification_code || `AGR-${String(l.id || "").toUpperCase()}`).toLowerCase();
          return vCode === target;
        });
        if (leaseMatch) {
          setResult({ found: true, receipt: null, lease: leaseMatch });
        } else {
          setResult({ found: false, receipt: null, lease: null });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code]);

  return (
    <div className="min-h-screen bg-[var(--lodale-bg)] text-[var(--lodale-ink)] flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-between">
          <Link to="/" className="font-display text-2xl font-bold text-[var(--lodale-primary)]">
            Lodale
          </Link>
          <PreviewTag />
        </div>

        {loading ? (
          <SkeletonCard />
        ) : result.found && result.receipt ? (
          <Card className="border-[var(--lodale-success)]/40">
            <CardContent className="space-y-4 py-4">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-[14px] bg-[var(--lodale-success-soft)] text-[var(--lodale-success)] flex items-center justify-center">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="font-display text-xl font-bold text-[var(--lodale-ink)]">
                    Genuine receipt
                  </h1>
                  <p className="text-xs text-[var(--lodale-ink-muted)] font-mono">
                    {result.receipt.code}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-[var(--lodale-border)] rounded-[14px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] px-4">
                <div className="flex items-center justify-between py-3 text-sm">
                  <span className="text-[var(--lodale-ink-muted)]">Amount</span>
                  <span className="font-bold text-[var(--lodale-ink)] tabular-nums">
                    {formatNaira(result.receipt.amount)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3 text-sm">
                  <span className="text-[var(--lodale-ink-muted)]">Date</span>
                  <span className="font-medium text-[var(--lodale-ink)]">
                    {formatDate(result.receipt.date)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3 text-sm">
                  <span className="text-[var(--lodale-ink-muted)]">Property</span>
                  <span className="font-medium text-[var(--lodale-ink)]">
                    {result.receipt.propertyName}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        ) : result.found && result.lease ? (
          <Card className="border-[var(--lodale-success)]/40">
            <CardContent className="space-y-4 py-4">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-[14px] bg-[var(--lodale-success-soft)] text-[var(--lodale-success)] flex items-center justify-center">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="font-display text-xl font-bold text-[var(--lodale-ink)]">
                    Genuine agreement
                  </h1>
                  <p className="text-xs text-[var(--lodale-ink-muted)] font-mono">
                    {result.lease.verification_code || code}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-[var(--lodale-border)] rounded-[14px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] px-4">
                <div className="flex items-center justify-between py-3 text-sm">
                  <span className="text-[var(--lodale-ink-muted)]">Property</span>
                  <span className="font-medium text-[var(--lodale-ink)]">{result.lease.property_name}</span>
                </div>
                <div className="flex items-center justify-between py-3 text-sm">
                  <span className="text-[var(--lodale-ink-muted)]">Tenant</span>
                  <span className="font-medium text-[var(--lodale-ink)]">{result.lease.tenant_name}</span>
                </div>
                <div className="flex items-center justify-between py-3 text-sm">
                  <span className="text-[var(--lodale-ink-muted)]">Annual Rent</span>
                  <span className="font-bold text-[var(--lodale-ink)] tabular-nums">
                    {formatNaira(result.lease.rent_amount || 0)}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="text-center space-y-3 py-8">
              <div className="mx-auto h-12 w-12 rounded-[14px] bg-[var(--lodale-surface-muted)] text-[var(--lodale-ink-muted)] flex items-center justify-center">
                <SearchX className="h-6 w-6" />
              </div>
              <h1 className="font-display text-xl font-bold text-[var(--lodale-ink)]">Not found</h1>
              <p className="text-sm text-[var(--lodale-ink-muted)]">
                No receipt matches verification code <span className="font-mono">{code || "—"}</span>.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

