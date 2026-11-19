import { useEffect, useState } from "react";
import { Lock, LogOut, ShieldCheck } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  formatDate,
  Input,
  PageHeader,
  PreviewTag,
  Switch,
  Timeline,
} from "../../components/ui";
import { listAuditLogs, recordAuditLog } from "../../services/mock/adminStore";
import { safeGetItem } from "../../utils/safeStorage";
import { triggerToast } from "../../context/ToastContext";

export default function AdminProfile() {
  const [name, setName] = useState(() => safeGetItem("session", "username") || "Lodale Admin");
  const [email] = useState(() => safeGetItem("session", "lastLoggedInEmail") || "admin@lodale.com");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [sessions, setSessions] = useState([
    { id: "cur", label: "Current Browser Session", current: true, lastSeen: new Date().toISOString() },
    { id: "old", label: "Chrome on Windows · Lagos", current: false, lastSeen: new Date(Date.now() - 86400000).toISOString() },
  ]);
  const [recentActivity, setRecentActivity] = useState([]);

  useEffect(() => {
    setRecentActivity(listAuditLogs().slice(0, 6));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader title="My Profile" description="Manage your administrator account, mandatory 2FA, and active sessions." />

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
                  <p className="text-xs text-[var(--lodale-ink-muted)]">Required for all admin accounts (cannot be turned off).</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <PreviewTag />
                <Switch checked disabled onChange={() => {}} />
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                onClick={() => {
                  recordAuditLog({ action: "Updated admin profile", target: email });
                  triggerToast("Profile saved.", "success");
                }}
              >
                Save Profile
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="lg:col-span-6 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Active Sessions</CardTitle>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setSessions((s) => s.filter((x) => x.current));
                  recordAuditLog({ action: "Signed out other admin sessions", target: email });
                  triggerToast("Other sessions signed out.", "info");
                }}
              >
                <LogOut className="h-3.5 w-3.5" /> Sign out other sessions
              </Button>
            </CardHeader>
            <CardContent className="divide-y divide-[var(--lodale-border)]">
              {sessions.map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between text-xs">
                  <span>{s.label}</span>
                  <Badge variant={s.current ? "verified" : "neutral"}>{s.current ? "Current" : formatDate(s.lastSeen)}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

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

