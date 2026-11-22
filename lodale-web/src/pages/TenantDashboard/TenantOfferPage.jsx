import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Clock, XCircle } from "lucide-react";
import {
  PageHeader,
  Card,
  CardContent,
  Button,
  Badge,
  formatNaira,
  formatDate,
  errorMessage,
} from "../../components/ui";
import { applicationService } from "../../services/applicationService";
import { apiClient } from "../../lib/apiClient";
import { now } from "../../lib/time";
import { triggerToast } from "../../context/ToastContext";
import ApplicationTimeline from "../../components/applications/ApplicationTimeline";
import NextStepCard from "../../components/applications/NextStepCard";
import { getStatusLabel, normalizeAppStatus } from "../../lib/applications/stateMachine";

function formatCountdown(expiresAt) {
  if (!expiresAt) return "72h window";
  const diff = new Date(expiresAt).getTime() - now();
  if (diff <= 0) return "Expired";
  const hours = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  return `${hours}h ${mins}m remaining`;
}

export default function TenantOfferPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [app, setApp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await applicationService.getApplicationById(id);
      setApp(data);
    } catch (err) {
      triggerToast(errorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDecision = async (status) => {
    setBusy(true);
    try {
      let updated;
      if (status === "offer_accepted") {
        const res = await apiClient(`/applications/${id}/offer/accept`, { method: "POST" });
        updated = res?.application || res;
      } else if (status === "withdrawn") {
        updated = await applicationService.withdrawApplication(id);
      } else {
        updated = await applicationService.updateStatus(id, status);
      }
      if (updated) setApp((prev) => ({ ...prev, ...updated }));
      triggerToast(
        status === "offer_accepted"
          ? "Offer accepted! Please review and sign your lease."
          : "Application withdrawn.",
        "success"
      );
      if (status === "offer_accepted") {
        navigate("/dashboard/tenant/documents");
      } else if (status === "withdrawn") {
        navigate("/dashboard/tenant/applications");
      }
    } catch (err) {
      triggerToast(errorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <p className="text-sm text-[var(--lodale-ink-muted)] p-4">Loading application details...</p>;
  }

  if (!app) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={() => navigate("/dashboard/tenant/applications")}>
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Back to Applications
        </Button>
        <p className="text-sm text-[var(--lodale-ink-muted)]">Application not found.</p>
      </div>
    );
  }

  const st = normalizeAppStatus(app.status);
  const isOfferActive = st === "offer_sent" || st === "approved";
  const annualRent = Number(app.rent_amount || 0);
  const serviceCharge = Number(app.service_charge || 0);
  const cautionDeposit = Number(app.caution_deposit || 0);
  const plan = String(app.payment_plan || "annual").toLowerCase();
  const divisor = plan === "monthly" ? 12 : plan === "quarterly" ? 4 : plan === "bi-annual" ? 2 : 1;
  const firstRentPortion = Math.round(annualRent / divisor);
  const moveInTotal = firstRentPortion + serviceCharge + cautionDeposit;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <Button variant="ghost" size="sm" onClick={() => navigate("/dashboard/tenant/applications")}>
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Back to Applications
        </Button>
        <Badge variant={isOfferActive ? "primary" : "neutral"}>{getStatusLabel(app.status)}</Badge>
      </div>

      <PageHeader
        title={app.property_name || "Tenancy Offer"}
        subtitle={`${app.unit_name ? `${app.unit_name} · ` : ""}${app.property_location || ""}`}
      />

      <NextStepCard application={app} role="tenant" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardContent className="p-6 space-y-5">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="text-base font-semibold text-[var(--lodale-ink)]">
                Financial Breakdown
              </h2>
              {app.offer_expires_at && isOfferActive && (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 text-amber-800 px-3 py-1 text-xs font-semibold">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{formatCountdown(app.offer_expires_at)}</span>
                </div>
              )}
            </div>

            <div className="divide-y divide-[var(--lodale-border)] text-sm">
              <div className="py-2.5 flex justify-between">
                <span className="text-[var(--lodale-ink-muted)]">Annual Rent ({plan} plan)</span>
                <span className="font-medium text-[var(--lodale-ink)]">{formatNaira(annualRent)}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-[var(--lodale-ink-muted)]">Initial Rent Installment</span>
                <span className="font-medium text-[var(--lodale-ink)]">{formatNaira(firstRentPortion)}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-[var(--lodale-ink-muted)]">Service Charge</span>
                <span className="font-medium text-[var(--lodale-ink)]">{formatNaira(serviceCharge)}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-[var(--lodale-ink-muted)]">Caution Deposit (Refundable)</span>
                <span className="font-medium text-[var(--lodale-ink)]">{formatNaira(cautionDeposit)}</span>
              </div>
              <div className="py-3 flex justify-between text-base font-bold text-[var(--lodale-ink)]">
                <span>Estimated Move-In Total</span>
                <span>{formatNaira(moveInTotal)}</span>
              </div>
            </div>

            {app.offer_expires_at && (
              <p className="text-xs text-[var(--lodale-ink-muted)]">
                Offer deadline: {formatDate(app.offer_expires_at)}
              </p>
            )}

            {isOfferActive && (
              <div className="flex flex-wrap gap-3 pt-2">
                <Button disabled={busy} onClick={() => handleDecision("offer_accepted")}>
                  <CheckCircle2 className="w-4 h-4 mr-1.5" />
                  Accept Offer & Review Lease
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => handleDecision("withdrawn")}
                >
                  <XCircle className="w-4 h-4 mr-1.5" />
                  Decline Offer
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 space-y-4">
            <h2 className="text-base font-semibold text-[var(--lodale-ink)]">Progress</h2>
            <ApplicationTimeline application={app} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
