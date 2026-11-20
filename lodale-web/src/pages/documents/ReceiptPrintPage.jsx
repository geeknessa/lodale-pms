import React, { useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Printer, QrCode, ShieldCheck } from "lucide-react";
import { Logo } from "../../components/Logo";
import { Button, Badge, formatDate, formatNaira } from "../../components/ui";
import { getDemoStore } from "../../lib/demoStore";
import { buildReceiptDocumentModel } from "../../lib/documents/receiptTemplate";
import { safeGetItem } from "../../utils/safeStorage";

function readUser() {
  try {
    const raw = safeGetItem("session", "lodale_user") || safeGetItem("local", "lodale_user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function ReceiptPrintPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = readUser();
  const store = getDemoStore();

  const receipt = useMemo(
    () => (store?.receipts || []).find((r) => String(r.id) === String(id)),
    [store, id]
  );
  const invoice = useMemo(
    () => (store?.invoices || []).find((i) => receipt && String(i.id) === String(receipt.invoice_id)),
    [store, receipt]
  );

  const authorized = useMemo(() => {
    if (!receipt || !user) return false;
    const role = String(user.role || user.primary_role || "").toLowerCase();
    if (role === "admin") return true;
    if (String(receipt.tenant_id) === String(user.id)) return true;
    if (String(receipt.landlord_id) === String(user.id)) return true;
    if (role === "manager") {
      return (store?.managers || []).some(
        (m) =>
          String(m.userId || m.user_id) === String(user.id) &&
          Array.isArray(m.propertyIds) &&
          m.propertyIds.map(String).includes(String(receipt.property_id))
      );
    }
    return false;
  }, [receipt, user, store]);

  const model = useMemo(() => buildReceiptDocumentModel(receipt, invoice), [receipt, invoice]);

  if (!receipt || !authorized || !model) {
    return (
      <div className="min-h-screen bg-[var(--lodale-bg)] flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-3">
          <h1 className="font-display text-2xl font-bold text-[var(--lodale-ink)]">
            Receipt Unavailable
          </h1>
          <p className="text-sm text-[var(--lodale-ink-muted)]">
            This receipt does not exist or you do not have access to view it.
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

      <article className="mx-auto max-w-[210mm] bg-white text-stone-900 p-10 sm:p-14 shadow-md print:shadow-none space-y-6">
        <header className="flex items-start justify-between border-b border-stone-200 pb-6">
          <div className="space-y-1">
            <Logo />
            <p className="text-xs text-stone-500">Official Payment Receipt</p>
          </div>
          <div className="text-right space-y-1">
            <Badge variant="verified">PAID</Badge>
            <p className="text-xs font-semibold">{model.receiptNumber}</p>
            <p className="text-xs text-stone-500">{model.date ? formatDate(model.date) : "—"}</p>
          </div>
        </header>

        <section>
          <h1 className="font-display text-2xl font-bold text-stone-900">Payment Receipt</h1>
          <p className="text-sm text-stone-600">
            Reference: <strong>{model.reference}</strong> · Channel: <strong>{model.method}</strong>
          </p>
        </section>

        <section className="grid grid-cols-2 gap-4 rounded-xl border border-stone-200 p-4 text-xs">
          <div>
            <p className="uppercase tracking-wider text-stone-500 font-semibold">Received From</p>
            <p className="text-sm font-semibold mt-0.5">{model.payerName}</p>
          </div>
          <div>
            <p className="uppercase tracking-wider text-stone-500 font-semibold">Beneficiary / Landlord</p>
            <p className="text-sm font-semibold mt-0.5">{model.payeeName}</p>
          </div>
          <div className="col-span-2">
            <p className="uppercase tracking-wider text-stone-500 font-semibold">Property</p>
            <p className="text-sm font-medium mt-0.5">{model.propertyName}</p>
          </div>
        </section>

        <section className="rounded-xl border border-stone-200 overflow-hidden text-sm">
          <div className="bg-stone-50 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-stone-500 flex justify-between">
            <span>Description</span>
            <span>Amount</span>
          </div>
          <div className="px-4 py-3 flex justify-between border-t border-stone-200">
            <span>{model.description}</span>
            <span className="font-semibold">{formatNaira(model.amount)}</span>
          </div>
          <div className="px-4 py-3 bg-stone-50 border-t border-stone-200 flex justify-between items-center font-bold text-base">
            <span>Total Paid</span>
            <span>{formatNaira(model.amount)}</span>
          </div>
          <div className="px-4 py-2 border-t border-stone-200 text-xs text-stone-600">
            Amount in words: <strong>{model.amountWords}</strong>
          </div>
        </section>

        <footer className="flex items-center justify-between gap-4 rounded-lg bg-stone-50 border border-stone-200 p-3 text-xs">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <div>
              <p className="font-semibold">Verification Code: {model.verificationCode}</p>
              <p className="text-stone-500">
                Verify online at{" "}
                <Link to={model.verifyPath} className="text-emerald-700 underline">
                  {model.verifyPath}
                </Link>
              </p>
            </div>
          </div>
          <QrCode className="w-8 h-8 text-stone-700 shrink-0" />
        </footer>
      </article>
    </div>
  );
}

