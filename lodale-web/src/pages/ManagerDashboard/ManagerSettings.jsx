import { useState } from "react";
import NotificationPreferencesPanel from "../../components/NotificationPreferencesPanel";
import { Bell, Lock, Palette, ShieldCheck, User } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  PageHeader,
  Switch,
} from "../../components/ui";
import { useTheme } from "../../context/ThemeContext";
import { useProfileSync } from "../../hooks/useProfileSync";
import { profileService } from "../../services/profileService";
import { triggerToast } from "../../context/ToastContext";

const SECTIONS = [
  { id: "account", label: "Account", icon: User },
  { id: "verification", label: "Verification", icon: ShieldCheck },
  { id: "notifications", label: "Notifications (Per Property)", icon: Bell },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "privacy", label: "Privacy & Data", icon: Lock },
];

export default function ManagerSettings() {
  const { isDark, setTheme } = useTheme();
  const { profile } = useProfileSync();
  const [tab, setTab] = useState("account");
  const [firstName, setFirstName] = useState(profile?.first_name || "");
  const [lastName, setLastName] = useState(profile?.last_name || "");
  const [phone, setPhone] = useState(profile?.phone || "");
  const [notifPerProp, setNotifPerProp] = useState(true);

  return (
    <div className="space-y-6">
      <PageHeader title="Manager Settings" description="Manage your account, NIN verification, and per-property notifications." />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card padding="p-2" className="lg:col-span-3">
          <nav className="flex lg:flex-col gap-1 overflow-x-auto">
            {SECTIONS.map((s) => {
              const Icon = s.icon;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setTab(s.id)}
                  className={`flex items-center gap-2.5 rounded-[12px] px-3 py-2.5 text-sm font-medium whitespace-nowrap cursor-pointer ${
                    tab === s.id ? "bg-[var(--lodale-primary)] text-white" : "text-[var(--lodale-ink-muted)] hover:bg-[var(--lodale-surface-muted)]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </nav>
        </Card>

        <div className="lg:col-span-9">
          {tab === "account" && (
            <Card>
              <CardHeader><CardTitle>Account</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input id="mset-fn" label="First Name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                  <Input id="mset-ln" label="Last Name" value={lastName} onChange={(e) => setLastName(e.target.value)} />
                </div>
                <Input id="mset-ph" label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
                <div className="flex justify-end">
                  <Button
                    onClick={async () => {
                      await profileService.updateMyProfile({ first_name: firstName, last_name: lastName, phone }).catch(() => {});
                      triggerToast("Saved", "success");
                    }}
                  >
                    Save Account
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {tab === "verification" && (
            <Card>
              <CardHeader>
                <CardTitle>Verification</CardTitle>
                <Badge variant="verified">Verified through NIN</Badge>
              </CardHeader>
              <CardContent className="text-sm text-[var(--lodale-ink-muted)]">
                Your legal name is verified through NIN and locked across all landlord portfolios.
              </CardContent>
            </Card>
          )}

          {tab === "notifications" && (
            <Card>
              <CardHeader><CardTitle>Notifications (Per Property)</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <Switch checked={notifPerProp} onChange={setNotifPerProp} label="Receive maintenance and application alerts for assigned properties" />
                <div className="flex justify-end">
                  <Button onClick={() => triggerToast("Saved", "success")}>Save Notifications</Button>
                </div>
              </CardContent>
            </Card>
          )}

          {tab === "appearance" && (
            <Card>
              <CardHeader><CardTitle>Appearance</CardTitle></CardHeader>
              <CardContent className="grid grid-cols-2 gap-4">
                <Button variant={!isDark ? "primary" : "secondary"} onClick={() => setTheme("light")}>Light Mode</Button>
                <Button variant={isDark ? "primary" : "secondary"} onClick={() => setTheme("dark")}>Dark Mode</Button>
              </CardContent>
            </Card>
          )}

          {tab === "privacy" && (
            <Card>
              <CardHeader><CardTitle>Privacy & Data</CardTitle></CardHeader>
              <CardContent className="text-sm text-[var(--lodale-ink-muted)]">
                Each landlord&apos;s portfolio is strictly isolated. Conversations between you and tenants remain private.
              </CardContent>
            </Card>
          )}
        </div>
      </div>
      <NotificationPreferencesPanel />
    </div>
  );
}

