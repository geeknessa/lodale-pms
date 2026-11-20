import React from "react";
import { CheckCircle2, Circle, Clock } from "lucide-react";
import { formatDate } from "../ui";
import { normalizeAppStatus } from "../../lib/applications/stateMachine";

const MILESTONES = [
  { key: "submitted", label: "Submitted" },
  { key: "under_review", label: "Under Review" },
  { key: "shortlisted", label: "Shortlisted" },
  { key: "offer_sent", label: "Offer Sent" },
  { key: "lease_in_progress", label: "Lease" },
  { key: "awaiting_move_in_payment", label: "Move-In Payment" },
  { key: "ready_for_move_in", label: "Handover" },
  { key: "active", label: "Active Tenancy" },
];

export default function ApplicationTimeline({ application }) {
  const current = normalizeAppStatus(application?.status);
  const currentIdx = MILESTONES.findIndex((m) => m.key === current || (current === "approved" && m.key === "offer_sent") || (current === "offer_accepted" && m.key === "lease_in_progress"));
  const events = Array.isArray(application?.timeline) ? application.timeline : [];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {MILESTONES.map((m, idx) => {
          const done = currentIdx >= 0 && idx < currentIdx;
          const active = idx === currentIdx;
          return (
            <div
              key={m.key}
              className={`flex items-center gap-2 rounded-[10px] border px-2.5 py-2 text-xs ${
                active
                  ? "border-[var(--lodale-primary)] bg-[var(--lodale-primary-soft)]/40 font-semibold text-[var(--lodale-ink)]"
                  : done
                  ? "border-[var(--lodale-border)] bg-[var(--lodale-surface)] text-[var(--lodale-ink)]"
                  : "border-[var(--lodale-border)] opacity-60 text-[var(--lodale-ink-muted)]"
              }`}
            >
              {done ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              ) : active ? (
                <Clock className="h-3.5 w-3.5 text-[var(--lodale-primary)] shrink-0" />
              ) : (
                <Circle className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">{m.label}</span>
            </div>
          );
        })}
      </div>

      {events.length > 0 && (
        <div className="space-y-2 border-l-2 border-[var(--lodale-border)] pl-3">
          {events.map((ev, i) => (
            <div key={`${ev.at || i}-${i}`} className="text-xs">
              <p className="font-medium text-[var(--lodale-ink)]">{ev.label || ev.status}</p>
              {ev.at && <p className="text-[11px] text-[var(--lodale-ink-muted)]">{formatDate(ev.at)}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

