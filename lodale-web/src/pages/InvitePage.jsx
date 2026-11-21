import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CheckCircle2, MailCheck, SearchX, XCircle } from "lucide-react";
import { Badge, Button, Card, CardContent, errorMessage, SkeletonCard } from "../components/ui";
import AuthShowcase from "../components/AuthShowcase";
import SignUp from "./SignUp";
import { lookupInviteToken, respondToInvite } from "../services/mock/inviteMock";
import { canManagerAcceptNewInvite } from "../services/mock/managersMock";
import { IS_LIVE_MODE } from "../lib/mode";
import { apiClient } from "../lib/apiClient";
import { triggerToast } from "../context/ToastContext";

export default function InvitePage() {
  const { token } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [invite, setInvite] = useState(null);
  const [accepted, setAccepted] = useState(false);
  const [declined, setDeclined] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const load = async () => {
      if (IS_LIVE_MODE) {
        try {
          const res = await apiClient(`/invites/${encodeURIComponent(token)}`);
          if (active) setInvite({ ...res, token });
        } catch (e) {
          if (active) setInvite({ valid: false, error: errorMessage(e, "Invitation not found.") });
        } finally {
          if (active) setLoading(false);
        }
        return;
      }
      lookupInviteToken(token)
        .then((res) => {
          if (active) setInvite({ ...res, token });
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    load();
    return () => {
      active = false;
    };
  }, [token]);

  if (accepted && invite?.valid) {
    return <SignUp inviteContext={invite} />;
  }

  const handleDecline = async () => {
    setBusy(true);
    try {
      if (IS_LIVE_MODE) {
        await apiClient(`/invites/${encodeURIComponent(token)}/respond`, {
          method: "POST",
          body: { decision: "declined" },
        });
      } else {
        await respondToInvite(token, "declined");
      }
      setDeclined(true);
      triggerToast("Invitation declined.", "info");
    } catch (e) {
      triggerToast(errorMessage(e, "Unable to decline invitation."), "error");
    } finally {
      setBusy(false);
    }
  };

  const handleAccept = async () => {
    if (!IS_LIVE_MODE && invite?.role === "manager" && !canManagerAcceptNewInvite()) {
      triggerToast("You are currently linked as an Exclusive manager and cannot accept other invitations.", "error");
      return;
    }
    if (IS_LIVE_MODE && invite?.existingAccount) {
      navigate(`/login?invite=${encodeURIComponent(token)}`);
      return;
    }
    if (!IS_LIVE_MODE) {
      await respondToInvite(token, "accepted");
    }
    setAccepted(true);
  };

  return (
    <div className="min-h-screen bg-[var(--lodale-bg)] text-[var(--lodale-ink)] grid grid-cols-1 lg:grid-cols-12">
      <AuthShowcase
        headline="You are invited to Lodale."
        subtitle="Accept your invitation to manage properties or start your verified tenancy."
      />
      <main className="lg:col-span-7 flex flex-col justify-center p-6 sm:p-10">
        <div className="w-full max-w-md mx-auto space-y-4">
          {loading ? (
            <SkeletonCard />
          ) : !invite?.valid ? (
            <Card>
              <CardContent className="text-center space-y-3 py-8">
                <SearchX className="h-10 w-10 text-[var(--lodale-ink-muted)] mx-auto" />
                <h1 className="font-display text-xl font-bold">Invitation not found</h1>
                <p className="text-sm text-[var(--lodale-ink-muted)]">
                  {invite?.error || "This invite link may have expired or been revoked."}
                </p>
                <Button variant="secondary" onClick={() => navigate("/explore")}>Explore Lodale</Button>
              </CardContent>
            </Card>
          ) : declined ? (
            <Card>
              <CardContent className="text-center space-y-3 py-8">
                <XCircle className="h-10 w-10 text-[var(--lodale-ink-muted)] mx-auto" />
                <h1 className="font-display text-xl font-bold">Invitation declined</h1>
                <p className="text-sm text-[var(--lodale-ink-muted)]">
                  You declined the invitation from {invite.landlordName}.
                </p>
                <Button variant="secondary" onClick={() => navigate("/explore")}>Go to Home</Button>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="space-y-5 py-6">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-[14px] bg-[var(--lodale-surface-muted)] text-[var(--lodale-primary)] flex items-center justify-center">
                    <MailCheck className="h-6 w-6" />
                  </div>
                  <div>
                    <h1 className="font-display text-xl font-bold">You&apos;re invited to Lodale</h1>
                    <p className="text-xs text-[var(--lodale-ink-muted)]">
                      Invited by <strong>{invite.landlordName}</strong>
                    </p>
                  </div>
                </div>

                <div className="rounded-[14px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-4 space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--lodale-ink-muted)]">Assigned Role</span>
                    <Badge variant="info" className="capitalize">{invite.role}</Badge>
                  </div>
                  {invite.email && (
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-[var(--lodale-ink-muted)]">Email</span>
                      <span className="font-medium">{invite.email}</span>
                    </div>
                  )}
                  <div className="flex items-start justify-between gap-4">
                    <span className="text-[var(--lodale-ink-muted)]">Properties</span>
                    <span className="text-right font-medium">
                      {Array.isArray(invite.properties) && invite.properties.length > 0
                        ? `${invite.properties.length} assigned`
                        : "Assigned upon activation"}
                    </span>
                  </div>
                </div>

                <div className="flex gap-3 justify-end">
                  <Button variant="secondary" loading={busy} onClick={handleDecline}>
                    Decline
                  </Button>
                  <Button loading={busy} onClick={handleAccept}>
                    <CheckCircle2 className="h-4 w-4" />
                    {invite.existingAccount ? "Sign in & Accept" : "Accept & Create Account"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
