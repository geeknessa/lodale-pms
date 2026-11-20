import React from "react";
import { ArrowRight } from "lucide-react";
import { Card, CardContent, Button } from "../ui";
import { normalizeAppStatus } from "../../lib/applications/stateMachine";

export default function NextStepCard({ application, role = "tenant", onAction, actionLabel }) {
  const st = normalizeAppStatus(application?.status);

  const getMessage = () => {
    if (role === "tenant") {
      if (st === "submitted" || st === "under_review") return "Your application is being reviewed by the landlord or property manager.";
      if (st === "info_requested") return "Additional information was requested. Submit your response to resume review.";
      if (st === "shortlisted") return "Great news — you are shortlisted! Expect an offer decision soon.";
      if (st === "approved" || st === "offer_sent") return "You have a 72-hour tenancy offer! Review the breakdown and accept before expiry.";
      if (st === "lease_in_progress") return "Review and sign your lease agreement to proceed to move-in payment.";
      if (st === "awaiting_move_in_payment") return "Pay your move-in invoice to unlock key handover and unit readiness.";
      if (st === "ready_for_move_in") return "Move-in confirmed! Check handover instructions and start date.";
      if (st === "active") return "Your tenancy is active. Welcome home!";
      if (st === "offer_expired") return "This 72-hour offer has expired. Contact the landlord if still available.";
      if (st === "declined") return "This application was not selected.";
      if (st === "withdrawn") return "You withdrew this application.";
      return "Track your application progress here.";
    }
    if (st === "submitted") return "Review applicant profile, guarantor status, and income qualification.";
    if (st === "under_review") return "Shortlist this applicant, request more info, or send an offer.";
    if (st === "info_requested") return "Waiting for applicant to submit the requested items.";
    if (st === "shortlisted") return "Ready for final approval & 72-hour offer dispatch.";
    if (st === "approved" || st === "offer_sent") return "Offer sent. Waiting for tenant acceptance within 72 hours.";
    if (st === "lease_in_progress") return "Lease drafted. Countersign once tenant signs.";
    if (st === "awaiting_move_in_payment") return "Lease executed. Waiting for move-in invoice payment.";
    if (st === "ready_for_move_in") return "Move-in payment received. Complete handover checklist.";
    if (st === "active") return "Tenancy is active.";
    return "Application closed.";
  };

  return (
    <Card className="border-[var(--lodale-primary)]/30 bg-[var(--lodale-primary-soft)]/25">
      <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--lodale-primary)]">
            Next Step
          </p>
          <p className="text-sm font-medium text-[var(--lodale-ink)]">{getMessage()}</p>
        </div>
        {onAction && actionLabel && (
          <Button size="sm" onClick={onAction}>
            {actionLabel}
            <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

