import { useEffect, useState } from "react";
import { Lock, ShieldCheck } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  errorMessage,
  formatDate,
  Input,
  PageHeader,
  Switch,
  Timeline,
} from "../../components/ui";
import { apiClient } from "../../lib/apiClient";
import { safeGetItem } from "../../utils/safeStorage";
import { triggerToast } from "../../context/ToastContext";

export default function AdminProfile() {
  const [name, setName] = useState(() => safeGetItem("session", "username") || "Administrator");
  const [email, setEmail] = useState(() => safeGetItem("session", "lastLoggedInEmail") || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [recentActivity, setRecentActivity] = useState([]);

  useEffect(() => {
    let active = true;
    apiClient("/auth/me")
      .then((res) => {
        const u = res?.user || res;
        if (!active || !u) return;
        const full = `${u.first_name || ""} ${u.last_name || ""}`.trim();
        if (full) setName(full);
        if (u.email) setEmail(u.email);
      })
      .catch(() => {});
    apiClient("/admin/audit-log")
      .then((rows) => {
        if (!active || !Array.isArray(rows)) return;
        setRecentActivity(
          rows.slice(0, 6).map((a) => ({
            id: a.id,
            action: a.action,
            target: a.target,
            time: a.created_at,
          }))
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const parts = name.trim().split(/\s+/);
      await apiClient("/users/me", {
        method: "PUT",
        body: {
          first_name: parts[0] || name.trim(),
          last_name: parts.slice(1).join(" ") || parts[0] || "",
        },
      });
      if (currentPassword && newPassword) {
        await apiClient("/users/me/change-password", {
          method: "PUT",
          body: { currentPassword, newPassword },
        });
        setCurrentPassword("");
        setNewPassword("");
      }
      triggerToast("Profile saved.", "success");
    } catch (e) {
      triggerToast(errorMessage(e, "Unable to save profile."), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="My Profile" description="Manage your administrator account, password, and recent audit activity." />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle>Admin Account</CardTitle>
            <Badge variant="verified"><ShieldCheck className="h-3.5 w-3.5" /> Admin</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input id="ap-name" label="Display Name" value={name} onChange={(e) => setName(e.target.value)} />
            <Input id="ap-email" label="Email" value={email} disabled />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--lodale-border)]">
              <Input id="ap-cpw" label="Current Password" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
              <Input id="ap-npw" label="New Password" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </div>
            <div className="flex items-center justify-between rounded-[14px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-3.5">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-[var(--lodale-primary)]" />
                <div>
                  <p className="text-sm font-semibold">Two-factor authentication</p>
                  <p className="text-xs text-[var(--lodale-ink-muted)]">Required for all admin accounts.</p>
                </div>
              </div>
              <Switch checked disabled onChange={() => {}} />
            </div>
            <div className="flex justify-end">
              <Button loading={saving} onClick={handleSave}>
                Save Profile
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="lg:col-span-6 space-y-6">
          <Card>
            <CardHeader><CardTitle>Recent Activity</CardTitle></CardHeader>
            <CardContent>
              {recentActivity.length === 0 ? (
                <p className="text-xs text-[var(--lodale-ink-muted)]">No recent activity.</p>
              ) : (
                <Timeline
                  items={recentActivity.map((a) => ({
                    id: a.id,
                    title: a.action,
                    description: a.target,
                    time: formatDate(a.time),
                    status: "done",
                  }))}
                />
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
