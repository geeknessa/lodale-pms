import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Printer, QrCode, ShieldCheck } from "lucide-react";
import { Logo } from "../../components/Logo";
import { Button, Badge, formatDate, formatNaira, SkeletonCard } from "../../components/ui";
import { apiClient } from "../../lib/apiClient";
import { buildLeaseDocumentModel } from "../../lib/documents/leaseTemplate";

export default function LeasePrintPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [lease, setLease] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiClient(`/leases/${id}`)
      .then((res) => {
        if (!active) return;
        const row = res?.lease || res || null;
        if (row && row.id) {
          setLease({
            ...row,
            property_name: row.property_name || row.property_title || "Property",
            tenant_signed: Boolean(row.tenant_signed || row.tenant_signed_at),
            landlord_signed: Boolean(row.landlord_signed || row.landlord_signed_at),
          });
        } else {
          setLease(null);
        }
      })
      .catch(() => {
        if (active) setLease(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const model = useMemo(() => buildLeaseDocumentModel(lease), [lease]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--lodale-bg)] flex items-center justify-center p-6">
        <div className="w-full max-w-md"><SkeletonCard /></div>
      </div>
    );
  }

  if (!lease || !model) {
    return (
      <div className="min-h-screen bg-[var(--lodale-bg)] flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-3">
          <h1 className="font-display text-2xl font-bold text-[var(--lodale-ink)]">
            Agreement Unavailable
          </h1>
          <p className="text-sm text-[var(--lodale-ink-muted)]">
            This lease agreement does not exist or you do not have access to view it.
          </p>
          <Button onClick={() => navigate(-1)}>Go Back</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-100 py-8 px-4 print:bg-white print:p-0">
      <div className="mx-auto max-w-[210mm] mb-4 flex items-center justify-between gap-3 print:hidden">
        <Button variant="outline" size="sm" onClick={() => navigate(-1)}>
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Back
        </Button>
        <Button size="sm" onClick={() => window.print()}>
          <Printer className="w-4 h-4 mr-1.5" />
          Print / Save as PDF
        </Button>
      </div>

      <article className="relative mx-auto max-w-[210mm] min-h-[297mm] bg-white text-stone-900 p-10 sm:p-14 shadow-md print:shadow-none space-y-6 overflow-hidden">
        <div className="pointer-events-none select-none absolute top-16 right-[-30px] rotate-12 border-4 border-stone-200 px-6 py-1 text-3xl font-bold tracking-widest text-stone-200 uppercase">
          {model.watermark}
        </div>

        <header className="flex items-start justify-between border-b border-stone-200 pb-6">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              {model.landlordLogoUrl && (
                <img src={model.landlordLogoUrl} alt="Landlord logo" className="h-10 max-w-[140px] object-contain" />
              )}
              <Logo />
            </div>
            <p className="text-xs text-stone-500">Lodale Digital Tenancy Agreement · v{model.version}</p>
          </div>
          <div className="text-right space-y-1">
            <Badge variant={model.isExecuted ? "verified" : "neutral"}>{model.watermark}</Badge>
            <p className="text-xs text-stone-500">Ref: {model.verificationCode}</p>
          </div>
        </header>

        <section className="space-y-2">
          <h1 className="font-display text-2xl font-bold text-stone-900">
            Residential Tenancy Agreement
          </h1>
          <p className="text-sm text-stone-600">
            Property: <strong>{model.propertyName}</strong>
            {model.unitName ? ` — ${model.unitName}` : ""}
          </p>
        </section>

        <section className="grid grid-cols-2 gap-4 rounded-xl border border-stone-200 p-4 text-xs">
          <div>
            <p className="uppercase tracking-wider text-stone-500 font-semibold">Landlord</p>
            <p className="text-sm font-semibold mt-0.5">{model.landlordName}</p>
          </div>
          <div>
            <p className="uppercase tracking-wider text-stone-500 font-semibold">Tenant</p>
            <p className="text-sm font-semibold mt-0.5">{model.tenantName}</p>
          </div>
          <div>
            <p className="uppercase tracking-wider text-stone-500 font-semibold">Term</p>
            <p className="text-sm font-medium mt-0.5">
              {model.startDate ? formatDate(model.startDate) : "—"} to{" "}
              {model.endDate ? formatDate(model.endDate) : "—"}
            </p>
          </div>
          <div>
            <p className="uppercase tracking-wider text-stone-500 font-semibold">Annual Rent ({model.rentPeriod})</p>
            <p className="text-sm font-bold mt-0.5">{formatNaira(model.annualRent)}</p>
            <p className="text-[11px] text-stone-500">{model.annualRentWords}</p>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500">
            Agreement Clauses
          </h2>
          <div className="space-y-3 text-xs leading-relaxed text-stone-800">
            {model.clauses.map((c, idx) => (
              <div key={c.id || idx} className="space-y-0.5">
                <p className="font-semibold text-stone-900">{c.title}</p>
                <p>{c.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-stone-200 pt-5 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500">
            Electronic Execution & Verification
          </h2>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div className="rounded-lg border border-stone-200 p-3 space-y-1.5">
              <p className="text-stone-500">Landlord Signature</p>
              {model.landlordSigned ? (
                <>
                  <p className="font-serif italic text-xl text-stone-900 leading-none border-b border-stone-300 pb-1 inline-block pr-4">
                    {model.landlordSignatureName}
                  </p>
                  <p className="text-[11px] text-emerald-700 font-medium">Signed ({model.landlordName})</p>
                </>
              ) : (
                <p className="font-semibold mt-1">Pending</p>
              )}
            </div>
            <div className="rounded-lg border border-stone-200 p-3 space-y-1.5">
              <p className="text-stone-500">Tenant Signature</p>
              {model.tenantSigned ? (
                <>
                  <p className="font-serif italic text-xl text-stone-900 leading-none border-b border-stone-300 pb-1 inline-block pr-4">
                    {model.tenantName}
                  </p>
                  <p className="text-[11px] text-emerald-700 font-medium">Signed</p>
                </>
              ) : (
                <p className="font-semibold mt-1">Pending</p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-lg bg-stone-50 border border-stone-200 p-3 text-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              <div>
                <p className="font-semibold">Document Hash: {model.hash}</p>
                <p className="text-stone-500">
                  Verify authenticity at{" "}
                  <Link to={model.verifyPath} className="text-emerald-700 underline">
                    {model.verifyPath}
                  </Link>
                </p>
              </div>
            </div>
            <QrCode className="w-8 h-8 text-stone-700 shrink-0" />
          </div>
        </section>
      </article>
    </div>
  );
}

