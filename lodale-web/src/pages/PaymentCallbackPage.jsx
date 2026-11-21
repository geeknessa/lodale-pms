import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, Loader2, Receipt } from "lucide-react";
import { Button, Card, CardContent, errorMessage } from "../components/ui";
import { Logo } from "../components/Logo";
import { apiClient } from "../lib/apiClient";

export default function PaymentCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const reference = params.get("reference") || params.get("trxref") || "";

  const [state, setState] = useState(reference ? "verifying" : "missing");
  const [receiptNumber, setReceiptNumber] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!reference) return;
    let active = true;
    const verify = async () => {
      try {
        const res = await apiClient(`/payments/${encodeURIComponent(reference)}/status`);
        if (!active) return;
        const st = String(res?.status || "").toLowerCase();
        if (st === "success") {
          setReceiptNumber(res.receiptNumber || "");
          setState("success");
        } else if (st === "failed" || st === "abandoned") {
          setMessage("This payment was not completed. You can retry from your Receipts page.");
          setState("failed");
        } else {
          setMessage("Your payment is still being confirmed by Paystack. Your receipt will appear automatically once settled.");
          setState("pending");
        }
      } catch (e) {
        if (!active) return;
        setMessage(errorMessage(e, "We could not verify this payment reference right now."));
        setState("failed");
      }
    };
    verify();
    return () => {
      active = false;
    };
  }, [reference]);

  return (
    <div className="min-h-screen bg-[var(--lodale-bg)] text-[var(--lodale-ink)] flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <Logo />
        </div>
        <Card>
          <CardContent className="text-center space-y-4 py-8">
            {state === "verifying" && (
              <>
                <Loader2 className="h-10 w-10 text-[var(--lodale-primary)] animate-spin mx-auto" />
                <h1 className="font-display text-2xl font-bold">Confirming Payment</h1>
                <p className="text-sm text-[var(--lodale-ink-muted)]">
                  Verifying reference <span className="font-mono font-medium">{reference}</span> with Paystack...
                </p>
              </>
            )}
            {state === "success" && (
              <>
                <CheckCircle2 className="h-12 w-12 text-[var(--lodale-success)] mx-auto" />
                <h1 className="font-display text-2xl font-bold">Payment Confirmed</h1>
                <p className="text-sm text-[var(--lodale-ink-muted)]">
                  Paid securely through Lodale.{receiptNumber ? ` Receipt ${receiptNumber} has been issued.` : ""}
                </p>
                <div className="pt-2 flex justify-center gap-3">
                  <Button onClick={() => navigate("/dashboard/tenant/receipts")}>
                    <Receipt className="h-4 w-4" /> View My Receipts
                  </Button>
                </div>
              </>
            )}
            {(state === "pending" || state === "failed" || state === "missing") && (
              <>
                <AlertCircle className="h-12 w-12 text-[var(--lodale-warning)] mx-auto" />
                <h1 className="font-display text-2xl font-bold">
                  {state === "missing" ? "No Payment Reference" : state === "pending" ? "Confirmation Pending" : "Payment Not Confirmed"}
                </h1>
                <p className="text-sm text-[var(--lodale-ink-muted)]">
                  {message || "Return to your Receipts page to view invoice status or start a payment."}
                </p>
                <div className="pt-2 flex justify-center gap-3">
                  <Button onClick={() => navigate("/dashboard/tenant/receipts")}>Go to Receipts</Button>
                  <Button variant="secondary" onClick={() => navigate("/dashboard/tenant/home")}>Dashboard</Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
