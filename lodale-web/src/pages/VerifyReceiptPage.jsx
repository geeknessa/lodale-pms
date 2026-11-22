import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, SearchX } from "lucide-react";
import { Card, CardContent, formatDate, formatNaira, SkeletonCard } from "../components/ui";
import { apiClient } from "../lib/apiClient";

export default function VerifyReceiptPage() {
  const { code } = useParams();
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState({ found: false, receipt: null });

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiClient(`/receipts/verify/${encodeURIComponent(String(code || "").trim())}`, { skipAuth: true })
      .then((res) => {
        if (!active) return;
        if (res?.found && res?.receipt) {
          setResult({ found: true, receipt: res.receipt });
        } else {
          setResult({ found: false, receipt: null });
        }
      })
      .catch(() => {
        if (active) setResult({ found: false, receipt: null });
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

