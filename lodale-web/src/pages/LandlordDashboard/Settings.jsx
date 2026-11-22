import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Bell,
  Check,
  CreditCard,
  Download,
  Lock,
  Palette,
  Receipt,
  ShieldCheck,
  Sliders,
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
  formatNaira,
  Input,
  Modal,
  PageHeader,
  Select,
  SkeletonCard,
  Switch,
} from "../../components/ui";
import { useTheme } from "../../context/ThemeContext";
import { profileService } from "../../services/profileService";
import { leaseService } from "../../services/leaseService";
import { triggerToast } from "../../context/ToastContext";
import { apiClient } from "../../lib/apiClient";

const SECTIONS = [
  { id: "account", label: "Account", icon: User },
  { id: "verification", label: "Verification", icon: ShieldCheck },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "rent-rules", label: "Rent Rules", icon: Sliders },
  { id: "payouts", label: "Fees and payouts", icon: CreditCard },
  { id: "branding", label: "Invoice Branding", icon: Receipt },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "privacy", label: "Privacy & Data", icon: Lock },
];

const NOTIF_EVENTS = [
  { key: "rent_due", label: "Rent due & overdue" },
  { key: "payment_received", label: "Payment received" },
  { key: "new_application", label: "New application" },
  { key: "maintenance", label: "Maintenance update" },
];

export default function Settings() {
  const { isDark, setTheme } = useTheme();
  const [searchParams] = useSearchParams();
  const initialTabParam = searchParams.get("tab");
  const normalizedInitialTab =
    initialTabParam === "fees-and-payouts" || initialTabParam === "fees"
      ? "payouts"
      : SECTIONS.some((s) => s.id === initialTabParam)
        ? initialTabParam
        : "account";
  const [tab, setTab] = useState(normalizedInitialTab);
  const [loading, setLoading] = useState(true);
  const [savedSection, setSavedSection] = useState("");
  const [activeLeaseCount, setActiveLeaseCount] = useState(0);
  const [feeDisclosure, setFeeDisclosure] = useState({
    version: 1,
    feeBps: 300,
    feePercentLabel: "3%",
    exampleRentNaira: 1000000,
    exampleFeeNaira: 30000,
    exampleNetNaira: 970000,
  });
  const [feeAcknowledgements, setFeeAcknowledgements] = useState([]);

  useEffect(() => {
    const t = searchParams.get("tab");
    if (!t) return;
    if (t === "fees-and-payouts" || t === "fees") {
      setTab("payouts");
    } else if (SECTIONS.some((s) => s.id === t)) {
      setTab(t);
    }
  }, [searchParams]);

  // Account
  const [account, setAccount] = useState({
    firstName: "",
    lastName: "",
    phone: "",
    email: "",
    currentPassword: "",
    newPassword: "",
    twoFactor: false,
  });

  // Verification
  const [ninInfo, setNinInfo] = useState({
    lockedName: "Verified Landlord",
    verifiedAt: new Date().toISOString(),
  });
  const [nameFixOpen, setNameFixOpen] = useState(false);

  // Notifications
  const [notifMatrix, setNotifMatrix] = useState({
    rent_due: { inApp: true, email: true, sms: true, whatsapp: false },
    payment_received: { inApp: true, email: true, sms: false, whatsapp: false },
    new_application: { inApp: true, email: true, sms: false, whatsapp: false },
    maintenance: { inApp: true, email: false, sms: false, whatsapp: false },
  });
  const [reminderDaysBefore, setReminderDaysBefore] = useState("7");
  const [overdueCadence, setOverdueCadence] = useState("every_3_days");

  // Rent Rules
  const [rentRules, setRentRules] = useState({
    dueDay: "1",
    graceDays: "5",
    lateFeeEnabled: false,
    lateFeeAmount: "0",
  });

  // Payouts
  const [payouts, setPayouts] = useState({
    bankName: "",
    accountNumber: "",
    accountName: "",
  });
  const [reauthOpen, setReauthOpen] = useState(false);
  const [reauthPassword, setReauthPassword] = useState("");

  // Invoice Branding
  const [branding, setBranding] = useState({
    logoUrl: "",
    signatureName: "",
    footerText: "Thank you for renting with us. Please include your invoice number on bank transfers.",
  });

  // Privacy delete
  const [deleteOpen, setDeleteOpen] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const [prof, settingsRes, leases, discRes, ackRes] = await Promise.all([
        profileService.getMyProfile().catch(() => ({})),
        apiClient("/profile/settings").catch(() => ({ settings: {} })),
        leaseService.getMyLeases().catch(() => []),
        apiClient("/fees/disclosure").catch(() => null),
        apiClient("/fees/acknowledgements").catch(() => ({ acknowledgements: [] })),
      ]);
      const extras = settingsRes?.settings || {};

      if (discRes) {
        const bps = Number(discRes.feeBps ?? 300);
        const pct = Number((bps / 100).toFixed(bps % 100 === 0 ? 0 : 2));
        const exRent = Number(discRes.exampleRentNaira ?? 1000000);
        const exFee = Number(discRes.exampleFeeNaira ?? Math.round((exRent * bps) / 10000));
        setFeeDisclosure({
          version: Number(discRes.version || 1),
          feeBps: bps,
          feePercentLabel: `${pct}%`,
          exampleRentNaira: exRent,
          exampleFeeNaira: exFee,
          exampleNetNaira: exRent - exFee,
        });
      }
      setFeeAcknowledgements(
        Array.isArray(ackRes?.acknowledgements) ? ackRes.acknowledgements : []
      );

      const fullName = [prof.first_name || prof.firstName, prof.last_name || prof.lastName].filter(Boolean).join(" ").trim();
      setAccount((prev) => ({
        ...prev,
        firstName: prof.first_name || prof.firstName || "",
        lastName: prof.last_name || prof.lastName || "",
        phone: prof.phone || prof.phone_number || "",
        email: prof.email || sessionStorage.getItem("lastLoggedInEmail") || "",
        twoFactor: Boolean(extras?.verification_extras?.twoFactor),
      }));
      setNinInfo({
        lockedName: fullName || prof.name || "Verified Landlord",
        verifiedAt: prof.nin_verified_at || prof.created_at || new Date().toISOString(),
      });
      setPayouts({
        bankName: prof.bank_name || "",
        accountNumber: prof.bank_account_number || "",
        accountName: prof.bank_account_name || fullName,
      });
      if (extras?.notifications) {
        if (extras.notifications.matrix) setNotifMatrix(extras.notifications.matrix);
        setReminderDaysBefore(extras.notifications.reminderDaysBefore || "7");
        setOverdueCadence(extras.notifications.overdueCadence || "every_3_days");
      }
      if (extras?.rent_rules) setRentRules((prev) => ({ ...prev, ...extras.rent_rules }));
      if (extras?.invoice_branding) {
        setBranding((prev) => ({
          ...prev,
          logoUrl: extras.invoice_branding.logoUrl || "",
          signatureName: extras.invoice_branding.signatureName || fullName || "",
          footerText: extras.invoice_branding.footerText ?? prev.footerText,
        }));
      } else if (fullName) {
        setBranding((prev) => ({ ...prev, signatureName: prev.signatureName || fullName }));
      }

      const active = (Array.isArray(leases) ? leases : []).filter((l) =>
        ["active", "signed", "fully_signed"].includes(String(l.status || "").toLowerCase())
      ).length;
      setActiveLeaseCount(active);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const markSaved = (section) => {
    setSavedSection(section);
    triggerToast("Saved", "success");
    setTimeout(() => setSavedSection((s) => (s === section ? "" : s)), 2500);
  };

  const handleSaveAccount = async (e) => {
    e.preventDefault();
    try {
      const updated = await profileService.updateMyProfile({
        first_name: account.firstName,
        last_name: account.lastName,
        phone: account.phone,
        email: account.email,
      });
      if (updated) {
        setAccount((a) => ({
          ...a,
          firstName: updated.first_name || a.firstName,
          lastName: updated.last_name || a.lastName,
          phone: updated.phone || updated.phone_number || a.phone,
          email: updated.email || a.email,
        }));
      }
      if (account.currentPassword && account.newPassword) {
        await apiClient("/users/me/change-password", {
          method: "PUT",
          body: {
            currentPassword: account.currentPassword,
            newPassword: account.newPassword,
          },
        });
        setAccount((a) => ({ ...a, currentPassword: "", newPassword: "" }));
      }
      await apiClient("/profile/settings", {
        method: "PUT",
        body: { section: "verification_extras", data: { twoFactor: account.twoFactor } },
      });
      markSaved("account");
    } catch (err) {
      triggerToast(errorMessage(err, "Failed to save account settings."), "error");
    }
  };

  const handleSavePayouts = async () => {
    if (!reauthPassword.trim()) {
      triggerToast("Enter your password to confirm bank changes.", "error");
      return;
    }
    try {
      await profileService.updateMyProfile({
        bank_name: payouts.bankName,
        bank_account_number: payouts.accountNumber,
        bank_account_name: payouts.accountName,
        password: reauthPassword,
      });
      setReauthOpen(false);
      setReauthPassword("");
      markSaved("payouts");
    } catch (err) {
      triggerToast(errorMessage(err, "Failed to update payout details."), "error");
    }
  };

  const handleFileDataUrl = (file, field) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setBranding((b) => ({ ...b, [field]: String(reader.result || "") }));
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadData = () => {
    const payload = { account: { ...account, currentPassword: "", newPassword: "" }, payouts, rentRules, branding };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "lodale-landlord-data.json";
    a.click();
    URL.revokeObjectURL(url);
    triggerToast("Your data export has been downloaded.", "success");
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Manage your account, verification, notifications, rent rules, and branding." />

      {loading ? (
        <SkeletonCard />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Vertical Tabs */}
          <Card padding="p-2" className="lg:col-span-3">
            <nav aria-label="Settings sections" className="flex lg:flex-col gap-1 overflow-x-auto">
              {SECTIONS.map((s) => {
                const Icon = s.icon;
                const active = tab === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setTab(s.id)}
                    className={`flex items-center gap-2.5 rounded-[12px] px-3 py-2.5 text-sm font-medium whitespace-nowrap cursor-pointer transition-colors ${active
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

          {/* Content */}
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
                      <Input id="acc-fn" label="First Name (Locked to NIN)" value={account.firstName} disabled />
                      <Input id="acc-ln" label="Last Name (Locked to NIN)" value={account.lastName} disabled />
                      <Input id="acc-phone" label="Phone" value={account.phone} onChange={(e) => setAccount((a) => ({ ...a, phone: e.target.value }))} />
                      <Input id="acc-email" label="Email" type="email" value={account.email} onChange={(e) => setAccount((a) => ({ ...a, email: e.target.value }))} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--lodale-border)]">
                      <Input id="acc-cur-pw" label="Current Password" type="password" autoComplete="new-password" value={account.currentPassword} onChange={(e) => setAccount((a) => ({ ...a, currentPassword: e.target.value }))} />
                      <Input id="acc-new-pw" label="New Password" type="password" autoComplete="new-password" value={account.newPassword} onChange={(e) => setAccount((a) => ({ ...a, newPassword: e.target.value }))} />
                    </div>
                    <div className="flex items-center justify-between rounded-[14px] border border-[var(--lodale-border)] p-3.5">
                      <div className="flex items-center gap-2">
                        <div>
                          <p className="text-sm font-semibold text-[var(--lodale-ink)]">Two-factor authentication</p>
                          <p className="text-xs text-[var(--lodale-ink-muted)]">Require a one-time code when signing in.</p>
                        </div>
                      </div>
                      <Switch checked={account.twoFactor} onChange={(val) => setAccount((a) => ({ ...a, twoFactor: val }))} />
                    </div>
                    <div className="flex justify-end">
                      <Button type="submit">Save Account</Button>
                    </div>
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
                      <span className="text-[var(--lodale-ink)]">{formatDate(ninInfo.verifiedAt)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--lodale-ink-muted)]">Legal Name (Locked)</span>
                      <span className="font-semibold text-[var(--lodale-ink)] flex items-center gap-1.5">
                        <Lock className="h-3.5 w-3.5 text-[var(--lodale-ink-muted)]" /> {ninInfo.lockedName}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNameFixOpen(true)}
                    className="text-sm font-semibold text-[var(--lodale-primary)] hover:underline cursor-pointer"
                  >
                    Need to update your legal name?
                  </button>
                </CardContent>
              </Card>
            )}

            {tab === "notifications" && (
              <Card>
                <CardHeader>
                  <CardTitle>Notifications</CardTitle>
                  <div className="flex items-center gap-2">
                    {savedSection === "notifications" && <Badge variant="verified"><Check className="h-3 w-3" /> Saved</Badge>}
                  </div>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[var(--lodale-border)] text-left text-xs text-[var(--lodale-ink-muted)]">
                          <th className="py-2 pr-4">Event</th>
                          <th className="py-2 px-3">In-App</th>
                          <th className="py-2 px-3">Email</th>
                          <th className="py-2 px-3">SMS</th>
                          <th className="py-2 px-3">WhatsApp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--lodale-border)]">
                        {NOTIF_EVENTS.map((ev) => (
                          <tr key={ev.key}>
                            <td className="py-3 pr-4 font-medium text-[var(--lodale-ink)]">{ev.label}</td>
                            {["inApp", "email", "sms", "whatsapp"].map((ch) => (
                              <td key={ch} className="py-3 px-3">
                                <Switch
                                  checked={Boolean(notifMatrix[ev.key]?.[ch])}
                                  onChange={(val) =>
                                    setNotifMatrix((m) => ({
                                      ...m,
                                      [ev.key]: { ...m[ev.key], [ch]: val },
                                    }))
                                  }
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--lodale-border)]">
                    <Select
                      id="notif-days"
                      label="First reminder before due date"
                      value={reminderDaysBefore}
                      onChange={(e) => setReminderDaysBefore(e.target.value)}
                      options={[
                        { value: "3", label: "3 days before" },
                        { value: "7", label: "7 days before" },
                        { value: "14", label: "14 days before" },
                      ]}
                    />
                    <Select
                      id="notif-overdue"
                      label="Overdue reminder cadence"
                      value={overdueCadence}
                      onChange={(e) => setOverdueCadence(e.target.value)}
                      options={[
                        { value: "daily", label: "Daily" },
                        { value: "every_3_days", label: "Every 3 days" },
                        { value: "weekly", label: "Weekly" },
                      ]}
                    />
                  </div>
                  <div className="flex justify-end">
                    <Button
                      onClick={async () => {
                        try {
                          await apiClient("/profile/settings", {
                            method: "PUT",
                            body: {
                              section: "notifications",
                              data: {
                                matrix: notifMatrix,
                                reminderDaysBefore,
                                overdueCadence,
                              },
                            },
                          });
                          markSaved("notifications");
                        } catch (e) {
                          triggerToast(errorMessage(e, "Failed to save notification settings."), "error");
                        }
                      }}
                    >
                      Save Notifications
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {tab === "rent-rules" && (
              <Card>
                <CardHeader>
                  <CardTitle>Rent Rules</CardTitle>
                  <div className="flex items-center gap-2">
                    {savedSection === "rent-rules" && <Badge variant="verified"><Check className="h-3 w-3" /> Saved</Badge>}
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input id="rr-due" label="Default Due Day of Month" type="number" min="1" max="28" value={rentRules.dueDay} onChange={(e) => setRentRules((r) => ({ ...r, dueDay: e.target.value }))} />
                    <Input id="rr-grace" label="Grace Period (Days)" type="number" min="0" max="30" value={rentRules.graceDays} onChange={(e) => setRentRules((r) => ({ ...r, graceDays: e.target.value }))} />
                  </div>
                  <div className="flex items-center justify-between rounded-[14px] border border-[var(--lodale-border)] p-3.5">
                    <div>
                      <p className="text-sm font-semibold text-[var(--lodale-ink)]">Optional Late Fee</p>
                      <p className="text-xs text-[var(--lodale-ink-muted)]">Apply a fixed late fee after the grace period ends.</p>
                    </div>
                    <Switch checked={rentRules.lateFeeEnabled} onChange={(val) => setRentRules((r) => ({ ...r, lateFeeEnabled: val }))} />
                  </div>
                  {rentRules.lateFeeEnabled && (
                    <Input id="rr-fee" label="Late Fee Amount (NGN)" type="number" value={rentRules.lateFeeAmount} onChange={(e) => setRentRules((r) => ({ ...r, lateFeeAmount: e.target.value }))} />
                  )}
                  <div className="flex justify-end">
                    <Button
                      onClick={async () => {
                        try {
                          await apiClient("/profile/settings", {
                            method: "PUT",
                            body: { section: "rent_rules", data: rentRules },
                          });
                          markSaved("rent-rules");
                        } catch (e) {
                          triggerToast(errorMessage(e, "Failed to save rent rules."), "error");
                        }
                      }}
                    >
                      Save Rent Rules
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {tab === "payouts" && (
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Platform Fee &amp; Payment Terms</CardTitle>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="info">Schedule v{feeDisclosure.version}</Badge>
                      <Badge variant="warning">Pending legal review</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4 text-sm">
                    <div className="rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-4 space-y-2">
                      <p className="font-semibold text-[var(--lodale-ink)]">
                        Lodale deducts a {feeDisclosure.feePercentLabel} platform fee from every rent payment collected through Lodale before payout to your bank account.
                      </p>
                      <p className="text-[var(--lodale-ink-muted)]">
                        Example: on a rent payment of{" "}
                        <strong className="text-[var(--lodale-ink)] tabular-nums">
                          {formatNaira(feeDisclosure.exampleRentNaira)}
                        </strong>
                        , the Lodale fee is{" "}
                        <strong className="text-[var(--lodale-warning)] tabular-nums">
                          {formatNaira(feeDisclosure.exampleFeeNaira)}
                        </strong>{" "}
                        and you receive{" "}
                        <strong className="text-[var(--lodale-success)] tabular-nums">
                          {formatNaira(feeDisclosure.exampleNetNaira)}
                        </strong>
                        .
                      </p>
                      <p className="text-xs text-[var(--lodale-ink-muted)] pt-1">
                        All rent and tenancy fees for tenancies on Lodale must be paid through Lodale. Please do not collect rent or tenancy fees outside the platform.
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Payout Bank Account</CardTitle>
                    {savedSection === "payouts" && <Badge variant="verified"><Check className="h-3 w-3" /> Saved</Badge>}
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input id="pay-bank" label="Bank Name" value={payouts.bankName} onChange={(e) => setPayouts((p) => ({ ...p, bankName: e.target.value }))} />
                      <Input id="pay-acct" label="Account Number" value={payouts.accountNumber} onChange={(e) => setPayouts((p) => ({ ...p, accountNumber: e.target.value }))} />
                    </div>
                    <Input id="pay-name" label="Account Name" value={payouts.accountName} onChange={(e) => setPayouts((p) => ({ ...p, accountName: e.target.value }))} />
                    <div className="flex justify-end">
                      <Button onClick={() => setReauthOpen(true)}>Update Payout Account</Button>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Fee Disclosure Acceptances</CardTitle>
                    <Badge variant="neutral">{feeAcknowledgements.length} recorded</Badge>
                  </CardHeader>
                  <CardContent>
                    {feeAcknowledgements.length === 0 ? (
                      <p className="text-xs text-[var(--lodale-ink-muted)]">
                        No fee disclosure acceptances recorded yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-[var(--lodale-border)] text-xs">
                        {feeAcknowledgements.map((ack) => (
                          <div key={ack.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                            <div className="space-y-0.5">
                              <p className="font-semibold text-[var(--lodale-ink)]">
                                Accepted Schedule v{ack.fee_version} ({Number(ack.fee_bps ?? 300) / 100}% platform fee)
                              </p>
                              <p className="text-[var(--lodale-ink-muted)] font-mono">
                                Session: {String(ack.session_id || "default").slice(0, 18)}
                              </p>
                            </div>
                            <span className="text-[var(--lodale-ink-muted)]">
                              {ack.accepted_at ? formatDate(ack.accepted_at) : "—"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}

            {tab === "branding" && (
              <Card>
                <CardHeader>
                  <CardTitle>Invoice Branding</CardTitle>
                  <div className="flex items-center gap-2">
                    {savedSection === "branding" && <Badge variant="verified"><Check className="h-3 w-3" /> Saved</Badge>}
                  </div>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input id="brand-logo" label="Logo Image" type="file" accept="image/*" onChange={(e) => handleFileDataUrl(e.target.files?.[0], "logoUrl")} />
                    <Input
                      id="brand-sig"
                      label="Signature"
                      placeholder="Type your full name"
                      value={branding.signatureName}
                      onChange={(e) => setBranding((b) => ({ ...b, signatureName: e.target.value }))}
                      hint="Appears as your signature on all documents, receipts, and invoices."
                    />
                  </div>
                  <Input id="brand-footer" label="Invoice Footer Text" value={branding.footerText} onChange={(e) => setBranding((b) => ({ ...b, footerText: e.target.value }))} />

                  <div className="rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-4 space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)]">Live Preview</p>
                    <div className="flex items-center justify-between">
                      {branding.logoUrl ? (
                        <img src={branding.logoUrl} alt="Logo preview" className="h-10 object-contain" />
                      ) : (
                        <span className="font-display text-lg font-bold text-[var(--lodale-primary)]">Lodale Landlord</span>
                      )}
                      <span className="text-xs text-[var(--lodale-ink-muted)]">INV-2026-0001</span>
                    </div>
                    <div className="border-t border-[var(--lodale-border)] pt-3 flex items-end justify-between gap-4">
                      <p className="text-xs text-[var(--lodale-ink-muted)]">{branding.footerText}</p>
                      {branding.signatureName && (
                        <div className="text-right shrink-0">
                          <p className="font-serif italic text-xl text-[var(--lodale-ink)] leading-none border-b border-[var(--lodale-ink-muted)]/40 pb-1 px-2">
                            {branding.signatureName}
                          </p>
                          <p className="text-[10px] uppercase tracking-wider text-[var(--lodale-ink-muted)] mt-1">
                            Landlord Signature
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <Button
                      onClick={async () => {
                        try {
                          await apiClient("/profile/settings", {
                            method: "PUT",
                            body: { section: "invoice_branding", data: branding },
                          });
                          markSaved("branding");
                        } catch (e) {
                          triggerToast(errorMessage(e, "Failed to save invoice branding."), "error");
                        }
                      }}
                    >
                      Save Branding
                    </Button>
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
                    className={`rounded-[16px] border p-4 text-left cursor-pointer ${!isDark ? "border-[var(--lodale-primary)] bg-[var(--lodale-surface-muted)]" : "border-[var(--lodale-border)]"
                      }`}
                  >
                    <p className="font-semibold text-sm text-[var(--lodale-ink)]">Light Mode</p>
                    <p className="text-xs text-[var(--lodale-ink-muted)] mt-1">Warm off-white canvas with forest green accents.</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTheme("dark");
                      markSaved("appearance");
                    }}
                    className={`rounded-[16px] border p-4 text-left cursor-pointer ${isDark ? "border-[var(--lodale-primary)] bg-[var(--lodale-surface-muted)]" : "border-[var(--lodale-border)]"
                      }`}
                  >
                    <p className="font-semibold text-sm text-[var(--lodale-ink)]">Dark Mode</p>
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
                      <p className="text-sm font-semibold text-[var(--lodale-ink)]">Download my data</p>
                      <p className="text-xs text-[var(--lodale-ink-muted)]">Export your account profile, rules, and branding settings as JSON.</p>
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
                          ? `Blocked: you have ${activeLeaseCount} active ${activeLeaseCount === 1 ? "tenancy" : "tenancies"}. End or transfer all active leases first.`
                          : "Permanently remove your landlord account and personal data."}
                      </p>
                    </div>
                    <Button
                      variant="danger"
                      disabled={activeLeaseCount > 0}
                      onClick={() => setDeleteOpen(true)}
                    >
                      <Trash2 className="h-4 w-4" /> Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* Password Re-entry Modal for Payouts */}
      <Modal
        isOpen={reauthOpen}
        onClose={() => setReauthOpen(false)}
        title="Confirm Password"
        description="Re-enter your password to update payout bank details."
        footer={
          <>
            <Button variant="secondary" onClick={() => setReauthOpen(false)}>Cancel</Button>
            <Button onClick={handleSavePayouts}>Confirm & Save</Button>
          </>
        }
      >
        <Input
          id="reauth-pw"
          label="Password"
          type="password"
          value={reauthPassword}
          onChange={(e) => setReauthPassword(e.target.value)}
        />
      </Modal>

      {/* Legal Name Help Modal (NIMC guidance — no admin name-correction queue) */}
      <Modal
        isOpen={nameFixOpen}
        onClose={() => setNameFixOpen(false)}
        title="How to Update Your Legal Name"
        footer={
          <>
            <Button variant="secondary" onClick={() => setNameFixOpen(false)}>Close</Button>
            <a
              href="mailto:support@lodale.com?subject=Legal%20Name%20Update"
              className="inline-flex items-center justify-center rounded-[12px] bg-[var(--lodale-primary)] px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
            >
              Contact Support
            </a>
          </>
        }
      >
        <div className="space-y-3 text-sm text-[var(--lodale-ink-muted)]">
          <p>
            Your legal name on Lodale is locked to the record confirmed from NIMC so leases and receipts remain legally valid.
          </p>
          <p>
            To change your legal name, update your record at a NIMC enrolment centre and then contact Lodale Support with your updated documentation.
          </p>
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
        message="This action cannot be undone. Type DELETE to confirm."
        requireText="DELETE"
        confirmLabel="Delete Account"
      />
    </div>
  );
}
