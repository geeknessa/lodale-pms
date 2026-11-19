import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Check,
  CreditCard,
  Download,
  Lock,
  Palette,
  ShieldCheck,
  Trash2,
  User,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  errorMessage,
  formatDate,
  Input,
  Modal,
  PageHeader,
  PreviewTag,
  Select,
  SkeletonCard,
  Switch,
} from "../../components/ui";
import { useTheme } from "../../context/ThemeContext";
import { profileService } from "../../services/profileService";
import { leaseService } from "../../services/leaseService";
import { requestNameCorrection, saveLandlordSettingsSection } from "../../services/mock/settingsMock";
import { getAutopayEnabled, setAutopayEnabled } from "../../services/mock/tenantHomeMock";
import { triggerToast } from "../../context/ToastContext";

const SECTIONS = [
  { id: "account", label: "Account", icon: User },
  { id: "verification", label: "Verification", icon: ShieldCheck },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "payments", label: "Payment Methods & Autopay", icon: CreditCard },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "privacy", label: "Privacy & Data", icon: Lock },
];

export default function TenantSettings() {
  const { isDark, setTheme } = useTheme();
  const [tab, setTab] = useState("account");
  const [loading, setLoading] = useState(true);
  const [savedSection, setSavedSection] = useState("");
  const [activeLeaseCount, setActiveLeaseCount] = useState(0);

  const [account, setAccount] = useState({
    firstName: "",
    lastName: "",
    phone: "",
    email: "",
    currentPassword: "",
    newPassword: "",
  });

  const [ninInfo, setNinInfo] = useState({
    lockedName: "Verified Tenant",
    verifiedAt: new Date().toISOString(),
  });
  const [nameFixOpen, setNameFixOpen] = useState(false);
  const [requestedName, setRequestedName] = useState("");
  const [nameReason, setNameReason] = useState("");

  const [channels, setChannels] = useState({ inApp: true, email: true, sms: true, whatsapp: false });
  const [reminderTiming, setReminderTiming] = useState("7");
  const [autopay, setAutopay] = useState(getAutopayEnabled);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [prof, leases] = await Promise.all([
        profileService.getMyProfile().catch(() => ({})),
        leaseService.getMyLeases().catch(() => []),
      ]);
      const fullName = [prof.first_name || prof.firstName, prof.last_name || prof.lastName].filter(Boolean).join(" ").trim();
      setAccount((a) => ({
        ...a,
        firstName: prof.first_name || prof.firstName || "",
        lastName: prof.last_name || prof.lastName || "",
        phone: prof.phone || prof.phone_number || "",
        email: prof.email || sessionStorage.getItem("lastLoggedInEmail") || "",
      }));
      setNinInfo({
        lockedName: fullName || prof.name || "Verified Tenant",
        verifiedAt: prof.nin_verified_at || prof.created_at || new Date().toISOString(),
      });
      const active = (Array.isArray(leases) ? leases : []).filter((l) =>
        ["active", "signed", "fully_signed"].includes(String(l.status || "").toLowerCase())
      ).length;
      setActiveLeaseCount(active);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const markSaved = (section) => {
    setSavedSection(section);
    triggerToast("Saved", "success");
    setTimeout(() => setSavedSection((s) => (s === section ? "" : s)), 2500);
  };

  const handleSaveAccount = async (e) => {
    e.preventDefault();
    try {
      await profileService.updateMyProfile({
        first_name: account.firstName,
        last_name: account.lastName,
        phone: account.phone,
        email: account.email,
      });
      markSaved("account");
    } catch (err) {
      triggerToast(errorMessage(err, "Unable to save account details."), "error");
    }
  };

  const handleDownloadData = () => {
    const payload = { account: { ...account, currentPassword: "", newPassword: "" }, channels, reminderTiming, autopay };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "lodale-tenant-data.json";
    a.click();
    URL.revokeObjectURL(url);
    triggerToast("Your data export has been downloaded.", "success");
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Manage your account, NIN verification, notifications, and privacy." />

      {loading ? (
        <SkeletonCard />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card padding="p-2" className="lg:col-span-3">
            <nav aria-label="Tenant settings sections" className="flex lg:flex-col gap-1 overflow-x-auto">
              {SECTIONS.map((s) => {
                const Icon = s.icon;
                const active = tab === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setTab(s.id)}
                    className={`flex items-center gap-2.5 rounded-[12px] px-3 py-2.5 text-sm font-medium whitespace-nowrap cursor-pointer transition-colors ${
                      active
                        ? "bg-[var(--lodale-primary)] text-white"
                        : "text-[var(--lodale-ink-muted)] hover:bg-[var(--lodale-surface-muted)] hover:text-[var(--lodale-ink)]"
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
                <CardHeader>
                  <CardTitle>Account</CardTitle>
                  {savedSection === "account" && <Badge variant="verified"><Check className="h-3 w-3" /> Saved</Badge>}
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSaveAccount} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input id="tacc-fn" label="First Name" value={account.firstName} onChange={(e) => setAccount((a) => ({ ...a, firstName: e.target.value }))} />
                      <Input id="tacc-ln" label="Last Name" value={account.lastName} onChange={(e) => setAccount((a) => ({ ...a, lastName: e.target.value }))} />
                      <Input id="tacc-phone" label="Phone" value={account.phone} onChange={(e) => setAccount((a) => ({ ...a, phone: e.target.value }))} />
                      <Input id="tacc-email" label="Email" type="email" value={account.email} onChange={(e) => setAccount((a) => ({ ...a, email: e.target.value }))} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--lodale-border)]">
                      <Input id="tacc-cpw" label="Current Password" type="password" value={account.currentPassword} onChange={(e) => setAccount((a) => ({ ...a, currentPassword: e.target.value }))} />
                      <Input id="tacc-npw" label="New Password" type="password" value={account.newPassword} onChange={(e) => setAccount((a) => ({ ...a, newPassword: e.target.value }))} />
                    </div>
                    <div className="flex justify-end"><Button type="submit">Save Account</Button></div>
                  </form>
                </CardContent>
              </Card>
            )}

            {tab === "verification" && (
              <Card>
                <CardHeader>
                  <CardTitle>Verification</CardTitle>
                  <Badge variant="verified">Verified through NIN</Badge>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-4 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-[var(--lodale-ink-muted)]">Status</span>
                      <span className="font-semibold text-[var(--lodale-success)]">Verified through NIN</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--lodale-ink-muted)]">Verified Date</span>
                      <span>{formatDate(ninInfo.verifiedAt)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--lodale-ink-muted)]">Legal Name (Locked)</span>
                      <span className="font-semibold flex items-center gap-1.5">
                        <Lock className="h-3.5 w-3.5 text-[var(--lodale-ink-muted)]" /> {ninInfo.lockedName}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNameFixOpen(true)}
                    className="text-sm font-semibold text-[var(--lodale-primary)] hover:underline cursor-pointer"
                  >
                    Request name correction
                  </button>
                </CardContent>
              </Card>
            )}

            {tab === "notifications" && (
              <Card>
                <CardHeader>
                  <CardTitle>Notifications</CardTitle>
                  <div className="flex items-center gap-2">
                    <PreviewTag />
                    {savedSection === "notifications" && <Badge variant="verified"><Check className="h-3 w-3" /> Saved</Badge>}
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { key: "inApp", label: "In-app" },
                      { key: "email", label: "Email" },
                      { key: "sms", label: "SMS" },
                      { key: "whatsapp", label: "WhatsApp" },
                    ].map((c) => (
                      <div key={c.key} className="rounded-[12px] border border-[var(--lodale-border)] p-3">
                        <Switch
                          checked={Boolean(channels[c.key])}
                          onChange={(val) => setChannels((p) => ({ ...p, [c.key]: val }))}
                          label={c.label}
                        />
                      </div>
                    ))}
                  </div>
                  <Select
                    id="tnotif-timing"
                    label="Rent Reminder Timing"
                    value={reminderTiming}
                    onChange={(e) => setReminderTiming(e.target.value)}
                    options={[
                      { value: "3", label: "3 days before due date" },
                      { value: "7", label: "7 days before due date" },
                      { value: "14", label: "14 days before due date" },
                    ]}
                  />
                  <div className="flex justify-end">
                    <Button
                      onClick={async () => {
                        await saveLandlordSettingsSection("tenant_notifications", { channels, reminderTiming });
                        markSaved("notifications");
                      }}
                    >
                      Save Notifications
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {tab === "payments" && (
              <Card>
                <CardHeader>
                  <CardTitle>Payment Methods & Autopay</CardTitle>
                  <PreviewTag />
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="rounded-[14px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-4 text-xs text-[var(--lodale-ink-muted)]">
                    Card details are never stored by Lodale. Payments are tokenised securely by our licensed payment partner.
                  </div>
                  <div className="flex items-center justify-between rounded-[14px] border border-[var(--lodale-border)] p-4">
                    <div>
                      <p className="text-sm font-semibold text-[var(--lodale-ink)]">Automatic Rent Payments</p>
                      <p className="text-xs text-[var(--lodale-ink-muted)]">You receive a warning 1 day before each scheduled charge.</p>
                    </div>
                    <Switch
                      checked={autopay}
                      onChange={async (val) => {
                        setAutopay(val);
                        await setAutopayEnabled(val);
                        markSaved("payments");
                      }}
                    />
                  </div>
                </CardContent>
              </Card>
            )}

            {tab === "appearance" && (
              <Card>
                <CardHeader>
                  <CardTitle>Appearance</CardTitle>
                  {savedSection === "appearance" && <Badge variant="verified"><Check className="h-3 w-3" /> Saved</Badge>}
                </CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      setTheme("light");
                      markSaved("appearance");
                    }}
                    className={`rounded-[16px] border p-4 text-left cursor-pointer ${
                      !isDark ? "border-[var(--lodale-primary)] bg-[var(--lodale-surface-muted)]" : "border-[var(--lodale-border)]"
                    }`}
                  >
                    <p className="font-semibold text-sm">Light Mode</p>
                    <p className="text-xs text-[var(--lodale-ink-muted)] mt-1">Warm off-white canvas with forest green accents.</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTheme("dark");
                      markSaved("appearance");
                    }}
                    className={`rounded-[16px] border p-4 text-left cursor-pointer ${
                      isDark ? "border-[var(--lodale-primary)] bg-[var(--lodale-surface-muted)]" : "border-[var(--lodale-border)]"
                    }`}
                  >
                    <p className="font-semibold text-sm">Dark Mode</p>
                    <p className="text-xs text-[var(--lodale-ink-muted)] mt-1">Deep forest slate for low-light environments.</p>
                  </button>
                </CardContent>
              </Card>
            )}

            {tab === "privacy" && (
              <Card>
                <CardHeader>
                  <CardTitle>Privacy & Data</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between gap-4 rounded-[14px] border border-[var(--lodale-border)] p-4">
                    <div>
                      <p className="text-sm font-semibold">Download my data</p>
                      <p className="text-xs text-[var(--lodale-ink-muted)]">Export your profile and notification preferences as JSON.</p>
                    </div>
                    <Button variant="secondary" onClick={handleDownloadData}>
                      <Download className="h-4 w-4" /> Download
                    </Button>
                  </div>
                  <div className="flex items-center justify-between gap-4 rounded-[14px] border border-[var(--lodale-danger)]/30 bg-[var(--lodale-danger-soft)] p-4">
                    <div>
                      <p className="text-sm font-semibold text-[var(--lodale-danger)]">Delete account</p>
                      <p className="text-xs text-[var(--lodale-ink-muted)]">
                        {activeLeaseCount > 0
                          ? `Blocked: you have ${activeLeaseCount} active ${activeLeaseCount === 1 ? "tenancy" : "tenancies"}. Complete or end your lease before deleting your account.`
                          : "Permanently remove your tenant account and personal data."}
                      </p>
                    </div>
                    <Button variant="danger" disabled={activeLeaseCount > 0} onClick={() => setDeleteOpen(true)}>
                      <Trash2 className="h-4 w-4" /> Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      <Modal
        isOpen={nameFixOpen}
        onClose={() => setNameFixOpen(false)}
        title="Request Name Correction"
        footer={
          <>
            <Button variant="secondary" onClick={() => setNameFixOpen(false)}>Cancel</Button>
            <Button
              onClick={async () => {
                if (!requestedName.trim()) {
                  triggerToast("Enter the corrected legal name.", "error");
                  return;
                }
                await requestNameCorrection({ currentName: ninInfo.lockedName, requestedName: requestedName.trim(), reason: nameReason.trim() });
                triggerToast("Name correction request submitted.", "success");
                setNameFixOpen(false);
                setRequestedName("");
                setNameReason("");
              }}
            >
              Submit Request
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input id="tfix-name" label="Requested Legal Name" value={requestedName} onChange={(e) => setRequestedName(e.target.value)} />
          <Input id="tfix-reason" label="Reason" value={nameReason} onChange={(e) => setNameReason(e.target.value)} />
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => {
          setDeleteOpen(false);
          triggerToast("Account deletion request submitted.", "info");
        }}
        title="Delete Account"
        message="This cannot be undone. Type DELETE to confirm."
        requireText="DELETE"
        confirmLabel="Delete Account"
      />
    </div>
  );
}
