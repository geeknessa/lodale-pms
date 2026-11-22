import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { API_BASE_URL } from "../lib/mode";
import { Button } from "./ui";

export default function LiveServerGate({ children }) {
  const [status, setStatus] = useState("checking");

  const checkHealth = useCallback(async () => {
    setStatus("checking");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`${API_BASE_URL}/health`, { signal: controller.signal });
      if (!res.ok) throw new Error("Unhealthy");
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

  if (status === "unreachable") {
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
            Could not connect to <code className="text-xs font-mono">{API_BASE_URL}</code>. Start the backend server and try again.
          </p>
          <div className="pt-2 flex justify-center">
            <Button onClick={checkHealth}>
              <RefreshCw className="w-4 h-4 mr-1.5" />
              Retry
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return children;
}
