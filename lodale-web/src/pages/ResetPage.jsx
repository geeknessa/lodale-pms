import { useState } from "react";
import { Link } from "react-router-dom";
import { RotateCcw, ShieldAlert } from "lucide-react";
import { Badge, Button, Card, CardContent } from "../components/ui";
import { Logo } from "../components/Logo";
import { resetApp } from "../lib/resetApp";
import { DATA_MODE } from "../lib/mode";

export default function ResetPage() {
  const [clearing, setClearing] = useState(false);

  const handleReset = async () => {
    setClearing(true);
    await resetApp({ redirectTo: "/login" });
  };

  return (
    <div className="min-h-screen bg-[var(--lodale-bg)] text-[var(--lodale-ink)] flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <Logo />
          <Badge variant="neutral">Mode: {DATA_MODE.toUpperCase()}</Badge>
        </div>

        <Card>
          <CardContent className="space-y-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[var(--lodale-danger-soft)] text-[var(--lodale-danger)]">
                <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-bold text-[var(--lodale-ink)]">
                  Clear this device
                </h1>
                <p className="text-sm text-[var(--lodale-ink-muted)] mt-1">
                  Erase all local Lodale browser data on this device — including saved sessions,
                  cached demo data, IndexedDB, service workers, and cookies — then return to sign in.
                </p>
              </div>
            </div>

            <div className="rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-3 text-xs text-[var(--lodale-ink-muted)]">
              This only clears data stored in your browser. It does not delete records from the
              Lodale database server.
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <Button
                variant="danger"
                loading={clearing}
                onClick={handleReset}
                className="flex-1"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Erase browser data
              </Button>
              <Link to="/login" className="sm:w-auto">
                <Button variant="secondary" className="w-full" disabled={clearing}>
                  Cancel
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
