import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { API_BASE_URL, IS_LIVE_MODE, IS_MOCK_MODE, PAYMENTS_PROVIDER } from "../lib/mode";
import { Button } from "./ui";

export default function LiveServerGate({ children }) {
  const [status, setStatus] = useState(IS_LIVE_MODE ? "checking" : "ok");
  const [health, setHealth] = useState(null);

  const checkHealth = useCallback(async () => {
    if (!IS_LIVE_MODE) {
      setStatus("ok");
      return;
    }
    setStatus("checking");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`${API_BASE_URL}/health`, { signal: controller.signal });
      if (!res.ok) throw new Error("Unhealthy");
      const data = await res.json().catch(() => ({}));
      setHealth(data);
      setStatus("ok");
    } catch {
      setStatus("unreachable");
    } finally {
      clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  const effectivePayments = health?.payments || PAYMENTS_PROVIDER;
  const chipLabel = IS_MOCK_MODE
    ? "MOCK data"
    : `LIVE · ${API_BASE_URL.replace(/\/api\/?$/, "")} · payments: ${effectivePayments}`;

  if (IS_LIVE_MODE && status === "unreachable") {
    return (
      <div className="min-h-screen bg-[var(--lodale-bg)] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-[20px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-8 text-center space-y-4 shadow-[var(--shadow-md)]">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-[var(--lodale-danger-soft)] text-[var(--lodale-danger)] flex items-center justify-center">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[var(--lodale-ink)]">
            Can&apos;t reach the Lodale server
          </h1>
          <p className="text-sm text-[var(--lodale-ink-muted)]">
            The app is running in <strong>LIVE</strong> mode and could not connect to{" "}
            <code className="text-xs font-mono">{API_BASE_URL}</code>. Start the backend server and try again.
          </p>
          <div className="pt-2 flex justify-center">
            <Button onClick={checkHealth}>
              <RefreshCw className="w-4 h-4 mr-1.5" />
              Retry
            </Button>
          </div>
        </div>
        {import.meta.env.DEV && (
          <div className="fixed bottom-3 left-3 z-50 rounded-full border border-[var(--lodale-border)] bg-[var(--lodale-surface)] px-3 py-1 text-[11px] font-medium text-[var(--lodale-ink-muted)] shadow-sm">
            {chipLabel}
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      {children}
      {import.meta.env.DEV && (
        <div
          data-testid="mode-indicator-chip"
          className="fixed bottom-3 left-3 z-50 rounded-full border border-[var(--lodale-border)] bg-[var(--lodale-surface)]/95 px-3 py-1 text-[11px] font-medium text-[var(--lodale-ink-muted)] shadow-sm print:hidden"
        >
          {chipLabel}
        </div>
      )}
    </>
  );
}
