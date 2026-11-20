import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { ShieldCheck, CheckCircle2, AlertCircle } from "lucide-react";
import { Logo } from "../components/Logo";
import { Card, CardContent, Button, Input, Badge, formatDate } from "../components/ui";
import { applicationService } from "../services/applicationService";

const MOCK_NIN_NAMES = [
  "Adebayo Ogunlesi",
  "Chukwuemeka Okafor",
  "Fatima Ibrahim",
  "Olusegun Adewale",
  "Ngozi Nwosu",
  "Abdullahi Musa",
];

export default function GuarantorPage() {
  const { token } = useParams();
  const [guarantor, setGuarantor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nin, setNin] = useState("");
  const [verifiedName, setVerifiedName] = useState("");
  const [signature, setSignature] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    applicationService
      .getGuarantorByToken(token)
      .then((g) => {
        if (active) {
          setGuarantor(g);
          setSignature(g?.name || "");
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || "Invalid or expired guarantor link.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleLookupNin = () => {
    if (nin.trim().length < 8) {
      setError("Please enter a valid 11-digit NIN.");
      return;
    }
    setError("");
    const seedIdx = nin
      .split("")
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % MOCK_NIN_NAMES.length;
    setVerifiedName(MOCK_NIN_NAMES[seedIdx]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!verifiedName) {
      setError("Please verify your NIN before signing.");
      return;
    }
    if (!signature.trim()) {
      setError("Please type your full name as your electronic signature.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const res = await applicationService.submitGuarantor(token, {
        nin: nin.trim(),
        verifiedName,
        signature: signature.trim(),
      });
      setGuarantor(res.guarantor);
    } catch (err) {
      setError(err?.message || "Failed to submit guarantor verification.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--lodale-bg)] px-4 py-10">
      <div className="mx-auto max-w-xl space-y-6">
        <div className="flex justify-center">
          <Logo />
        </div>

        <Card>
          <CardContent className="p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[var(--lodale-primary-soft)] flex items-center justify-center text-[var(--lodale-primary)]">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-bold text-[var(--lodale-ink)]">
                  Guarantor Verification
                </h1>
                <p className="text-xs text-[var(--lodale-ink-muted)]">
                  Verify identity and countersign tenancy guarantee
                </p>
              </div>
            </div>

            {loading ? (
              <p className="text-sm text-[var(--lodale-ink-muted)]">Loading guarantor request...</p>
            ) : !guarantor ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error || "Guarantor request not found."}</span>
              </div>
            ) : guarantor.status === "verified" ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 space-y-2 text-emerald-900">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span>Guarantor Verified & Signed</span>
                </div>
                <p className="text-sm">
                  Thank you, <strong>{guarantor.name}</strong>. Your guarantee for{" "}
                  <strong>{guarantor.tenant_name}</strong> at{" "}
                  <strong>{guarantor.property_name}</strong> was recorded on{" "}
                  {formatDate(guarantor.signed_at)}.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="rounded-xl border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)]/40 p-4 text-sm space-y-1">
                  <p>
                    <span className="text-[var(--lodale-ink-muted)]">Applicant:</span>{" "}
                    <strong>{guarantor.tenant_name}</strong>
                  </p>
                  <p>
                    <span className="text-[var(--lodale-ink-muted)]">Property:</span>{" "}
                    <strong>{guarantor.property_name}</strong>
                  </p>
                  <p>
                    <span className="text-[var(--lodale-ink-muted)]">Nominated Guarantor:</span>{" "}
                    <strong>{guarantor.name}</strong> ({guarantor.relationship})
                  </p>
                </div>

                {error && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                    {error}
                  </div>
                )}

                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Input
                      label="National Identification Number (NIN)"
                      placeholder="Enter 11-digit NIN"
                      value={nin}
                      onChange={(e) => setNin(e.target.value)}
                    />
                  </div>
                  <Button type="button" variant="outline" onClick={handleLookupNin}>
                    Verify NIN
                  </Button>
                </div>

                {verifiedName && (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800">
                    <Badge variant="success">NIN Verified</Badge>
                    <span>Matched Identity: <strong>{verifiedName}</strong></span>
                  </div>
                )}

                <Input
                  label="Electronic Signature (Type your full legal name)"
                  placeholder="Type your full name to sign"
                  value={signature}
                  onChange={(e) => setSignature(e.target.value)}
                />

                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? "Submitting..." : "Confirm & Sign Guarantee"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

