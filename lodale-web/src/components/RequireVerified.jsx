import { ShieldAlert } from "lucide-react";
import { Card, CardContent } from "./ui";
import { safeGetItem } from "../utils/safeStorage";

export function isUserVerificationPending() {
  try {
    const raw = safeGetItem("session", "lodale_user") || safeGetItem("local", "lodale_user");
    const user = raw ? JSON.parse(raw) : {};
    const status = String(user?.id_verification_status || safeGetItem("session", "id_verification_status") || "").toLowerCase();
    return status === "pending" || status === "manual_review";
  } catch {
    return false;
  }
}

export default function RequireVerified({ actionLabel = "complete this action", children }) {
  if (isUserVerificationPending()) {
    return (
      <Card className="border-[var(--lodale-warning)]/40 bg-[var(--lodale-warning-soft)]">
        <CardContent className="flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-[var(--lodale-warning)] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[var(--lodale-ink)]">Identity verification in review</p>
            <p className="text-xs text-[var(--lodale-ink-muted)]">
              Your alternative ID is under manual review. You cannot {actionLabel} until our team approves it.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }
  return children;
}

