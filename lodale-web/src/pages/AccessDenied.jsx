import { useNavigate } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { Logo } from "../components/Logo";
import { Button, Card, CardContent } from "../components/ui";
import { safeGetItem } from "../utils/safeStorage";
import { redirectPathForRole } from "../utils/roleRedirect";

export default function AccessDenied() {
  const navigate = useNavigate();

  const handleGoBack = () => {
    let primaryRole = safeGetItem("session", "primary_role") || safeGetItem("session", "userRole") || "";
    try {
      const raw = safeGetItem("session", "lodale_user");
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed?.primary_role) primaryRole = parsed.primary_role;
    } catch {
      // ignore
    }
    if (!primaryRole) {
      navigate("/explore");
      return;
    }
    navigate(redirectPathForRole(primaryRole));
  };

  return (
    <div className="min-h-screen bg-[var(--lodale-bg)] text-[var(--lodale-ink)] flex flex-col items-center justify-center p-6 text-center">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <Logo />
        </div>

        <Card>
          <CardContent className="space-y-5 py-6">
            <div className="flex justify-center text-[var(--lodale-danger)]">
              <ShieldAlert className="h-14 w-14" />
            </div>
            <div className="space-y-2">
              <h1 className="font-display text-2xl font-bold">Access Denied</h1>
              <p className="text-sm text-[var(--lodale-ink-muted)] leading-relaxed">
                You do not have permission to view this page. Return to your dashboard.
              </p>
            </div>
            <Button onClick={handleGoBack} className="w-full">
              Go to Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
