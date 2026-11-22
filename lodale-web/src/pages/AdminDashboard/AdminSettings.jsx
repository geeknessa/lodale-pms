import { useEffect, useState } from "react";
import NotificationPreferencesPanel from "../../components/NotificationPreferencesPanel";
import { useSearchParams } from "react-router-dom";
import { API_BASE_URL, PAYMENTS_PROVIDER } from "../../lib/mode";
import {
  Check,
  CreditCard,
  FileText,
  Percent,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  ConfirmDialog,
  formatNaira,
  Input,
  Modal,
  PageHeader,
  Select,
  Switch,
} from "../../components/ui";
import { apiClient } from "../../lib/apiClient";
import { triggerToast } from "../../context/ToastContext";
import AdminRecycleBin from "./AdminRecycleBin";

const DEFAULT_FEES_SETTING = {
  version: 1,
  platform_fee_bps: 300,
  fee_line_types: ["rent"],
  paystack_fee_bearer: "account",
  disclosure_template:
    "Lodale takes {fee}% of every rent payment collected through Lodale. The tenant pays the full invoice amount and the fee is deducted from your payout before settlement.\n\nExample: on a rent payment of ₦1,000,000, the Lodale fee is {example_fee} and you receive {example_net}.\n\nAll rent and tenancy fees must be paid through Lodale.",
};

const INITIAL_SETTINGS = {
  autoApproval: { current: { maxRentNgn: 15000000, requireVerifiedLandlord: true, requireOwnershipProof: false, bannedWords: ["wire transfer only", "urgent distress", "crypto only"] }, versions: [] },
  verification: { current: { maxNinLookupsPerDay: 3, docExpiryDays: 14, allowAlternativeId: true }, versions: [] },
  fees: { current: { ...DEFAULT_FEES_SETTING }, versions: [] },
  paymentPartner: { current: { provider: "Paystack Nigeria", settlementWindowHours: 24 }, versions: [] },
  notifications: { current: { emailFooter: "Lodale Verified Rentals · Nigeria", smsSenderId: "LODALE" }, versions: [] },
  legal: { current: { termsVersion: "v2.4", noticeDaysDefault: 30 }, versions: [] },
  adminRoles: { current: { requireDualApprovalForRiskyChanges: true, twoFactorRequired: false }, versions: [] },
};

const SECTIONS = [
  { id: "autoApproval", label: "Listing rules", icon: Sliders, risky: true },
  { id: "verification", label: "Verification", icon: ShieldCheck, risky: false },
  { id: "fees", label: "Fees", icon: Percent, risky: true },
  { id: "paymentPartner", label: "Payment partner", icon: CreditCard, risky: true },
  { id: "templatesLegal", label: "Templates and legal", icon: FileText, risky: true },
  { id: "adminRoles", label: "Admin roles", icon: Users, risky: false },
  { id: "recycleBin", label: "Recycle Bin", icon: Trash2, risky: false },
];

const FEE_LINE_TYPES = [
  { id: "rent", label: "Rent" },
  { id: "service_charge", label: "Service charge" },
  { id: "deposit", label: "Caution deposit" },
  { id: "late_fee", label: "Late fee" },
  { id: "other", label: "Other charges" },
];

function renderDisclosurePreview(feeBps, template) {
  const bps = Number(feeBps ?? 300);
  const feePct = (bps / 100).toFixed(bps % 100 === 0 ? 0 : 2);
  const exampleRent = 1_000_000;
  const exampleFee = Math.round((exampleRent * bps) / 10000);
  const exampleNet = exampleRent - exampleFee;
  const tpl = template || DEFAULT_FEES_SETTING.disclosure_template;
  return tpl
    .replaceAll("{fee}", feePct)
    .replaceAll("{example_fee}", formatNaira(exampleFee))
    .replaceAll("{example_net}", formatNaira(exampleNet));
}

export default function AdminSettings() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") === "recycle-bin" ? "recycleBin" : "autoApproval";
  const [tab, setTab] = useState(initialTab);
  const [settings, setSettings] = useState(INITIAL_SETTINGS);
  const [adminRoster, setAdminRoster] = useState([]);
  const [savedFlag, setSavedFlag] = useState("");
  const [dirty, setDirty] = useState(false);
  const [pendingTab, setPendingTab] = useState(null);
  const [bannedInput, setBannedInput] = useState("");
  const [legalModal, setLegalModal] = useState(null);
  const [legalDraft, setLegalDraft] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteFirstName, setInviteFirstName] = useState("");
  const [inviteLastName, setInviteLastName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("support");
  const [invitingAdmin, setInvitingAdmin] = useState(false);
  const [serverHealth, setServerHealth] = useState(null);
  const [healthLoading, setHealthLoading] = useState(false);

  const loadServerHealth = async (showToast = false) => {
    setHealthLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/health`, { cache: "no-store" });
      const data = await res.json();
      setServerHealth(data);
      if (showToast) {
        const ps = data?.paystack;
        const msg = ps?.configured
          ? `Server reachable · Paystack ${ps.mode || "configured"} · provider: ${data?.payments || "unknown"}.`
          : `Server reachable · Paystack not configured · provider: ${data?.payments || "unknown"}.`;
        triggerToast(msg, ps?.configured ? "success" : "info");
      }
    } catch {
      setServerHealth(null);
      if (showToast) {
        triggerToast("Could not reach the Lodale server health endpoint.", "error");
      }
    } finally {
      setHealthLoading(false);
    }
  };

  const loadAdminRoster = () => {
    apiClient("/admin/admins")
      .then((rows) => {
        if (Array.isArray(rows)) setAdminRoster(rows);
      })
      .catch(() => { });
  };

  useEffect(() => {
    loadServerHealth(false);
    loadAdminRoster();
    apiClient("/admin/settings")
      .then((rows) => {
        if (!Array.isArray(rows)) return;
        setSettings((prev) => {
          const next = { ...prev };
          for (const r of rows) {
            next[r.section] = {
              current: r.current_value || {},
              versions: (r.versions || []).map((v, idx) => ({
                id: v.id || `ver-${idx}`,
                savedAt: v.savedAt || r.updated_at,
                data: v.value || v.data || {},
                status: "applied",
              })),
              pendingChange: r.pending_change || null,
            };
          }
          return next;
        });
      })
      .catch(() => { });
  }, []);

  const sectionMeta = SECTIONS.find((s) => s.id === tab);

  const applyTab = (id) => {
    setTab(id);
    setDirty(false);
    setSearchParams(id === "recycleBin" ? { tab: "recycle-bin" } : {});
  };

  const selectTab = (id) => {
    if (id === tab) return;
    if (dirty) {
      setPendingTab(id);
      return;
    }
    applyTab(id);
  };

  const currentSec =
    tab === "templatesLegal"
      ? {
        current: {
          ...(settings.notifications?.current || {}),
          ...(settings.legal?.current || {}),
        },
        versions: [...(settings.notifications?.versions || []), ...(settings.legal?.versions || [])],
      }
      : settings[tab] || { current: {}, versions: [] };

  const updateDraftField = (key, val) => {
    setDirty(true);
    if (tab === "templatesLegal") {
      const isNotif = key === "emailFooter" || key === "smsSenderId";
      const targetKey = isNotif ? "notifications" : "legal";
      setSettings((prev) => ({
        ...prev,
        [targetKey]: {
          ...(prev[targetKey] || { current: {}, versions: [] }),
          current: { ...(prev[targetKey]?.current || {}), [key]: val },
        },
      }));
      return;
    }
    setSettings((prev) => ({
      ...prev,
      [tab]: {
        ...(prev[tab] || { current: {}, versions: [] }),
        current: { ...(prev[tab]?.current || {}), [key]: val },
      },
    }));
  };

  const handleSave = async () => {
    try {
      const res = await apiClient(`/admin/settings/${tab}`, {
        method: "PUT",
        body: { value: currentSec.current },
      });
      setSettings((prev) => ({
        ...prev,
        [tab]: {
          current: res.current_value || currentSec.current,
          versions: (res.versions || []).map((v, idx) => ({
            id: v.id || `ver-${idx}`,
            savedAt: v.savedAt || new Date().toISOString(),
            data: v.value || v.data || {},
            status: "applied",
          })),
          pendingChange: res.pending_change || null,
        },
      }));
      setSavedFlag(tab);
      setDirty(false);
      triggerToast(
        res.requiresSecondAdmin || sectionMeta?.risky
          ? "Change logged — awaiting second admin approval."
          : "Platform setting saved.",
        res.requiresSecondAdmin || sectionMeta?.risky ? "info" : "success"
      );
    } catch (e) {
      triggerToast(e.message || "Failed to save setting.", "error");
    }
  };

  const handleApprovePending = async () => {
    try {
      const res = await apiClient(`/admin/settings/${tab}`, {
        method: "PUT",
        body: { value: currentSec.pendingChange?.value || currentSec.current, approvePending: true },
      });
      setSettings((prev) => ({
        ...prev,
        [tab]: {
          current: res.current_value || currentSec.current,
          versions: (res.versions || []).map((v, idx) => ({
            id: v.id || `ver-${idx}`,
            savedAt: v.savedAt || new Date().toISOString(),
            data: v.value || v.data || {},
            status: "approved_by_2nd_admin",
          })),
          pendingChange: null,
        },
      }));
      triggerToast("Second admin approval recorded and version incremented.", "success");
    } catch (e) {
      triggerToast(e.message || "A second, different admin must approve this change.", "error");
    }
  };

  const handleRollback = async () => {
    const targetSec = tab === "templatesLegal" ? "legal" : tab;
    try {
      const res = await apiClient(`/admin/settings/${targetSec}/rollback`, { method: "POST" });
      setSettings((prev) => ({
        ...prev,
        [targetSec]: {
          current: res.current_value || {},
          versions: (res.versions || []).map((v, idx) => ({
            id: v.id || `ver-${idx}`,
            savedAt: v.savedAt || new Date().toISOString(),
            data: v.value || v.data || {},
            status: "applied",
          })),
          pendingChange: null,
        },
      }));
      triggerToast("Rolled back to previous version.", "info");
    } catch (e) {
      triggerToast(e.message || "Rollback failed.", "error");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Configure listing rules, verification, payment partner, templates, admin roles, and recycle bin."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card padding="p-2" className="lg:col-span-3">
          <nav aria-label="Platform settings" className="flex lg:flex-col gap-1 overflow-x-auto no-scrollbar">
            {SECTIONS.map((s) => {
              const Icon = s.icon;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => selectTab(s.id)}
                  className={`flex min-h-[44px] items-center gap-2.5 rounded-[12px] px-3 py-2 text-sm font-medium whitespace-nowrap cursor-pointer ${tab === s.id
                    ? "bg-[var(--lodale-primary)] text-white"
                    : "text-[var(--lodale-ink-muted)] hover:bg-[var(--lodale-surface-muted)]"
                    }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </nav>
        </Card>

        <div className="lg:col-span-9 space-y-6 min-w-0">
          {tab === "recycleBin" ? (
            <AdminRecycleBin embedded />
          ) : (
            <>
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <CardTitle>{sectionMeta?.label}</CardTitle>
                    {sectionMeta?.risky && <Badge variant="warning">Requires 2nd Admin</Badge>}
                  </div>
                  {savedFlag === tab && <Badge variant="verified"><Check className="h-3 w-3" /> Saved</Badge>}
                </CardHeader>
                <CardContent className="space-y-4">
                  {tab === "autoApproval" && (
                    <>
                      <Input id="as-max" label="Max Auto-Approval Rent (NGN)" type="number" value={currentSec.current.maxRentNgn || ""} onChange={(e) => updateDraftField("maxRentNgn", Number(e.target.value))} />
                      <Switch checked={Boolean(currentSec.current.requireVerifiedLandlord)} onChange={(v) => updateDraftField("requireVerifiedLandlord", v)} label="Require ID-verified landlord" />
                      <Switch checked={Boolean(currentSec.current.requireOwnershipProof)} onChange={(v) => updateDraftField("requireOwnershipProof", v)} label="Require ownership proof" />
                      <div className="space-y-2 pt-2 border-t border-[var(--lodale-border)]">
                        <p className="text-xs font-semibold text-[var(--lodale-ink)]">Banned listing words</p>
                        <div className="flex flex-wrap gap-1.5">
                          {(currentSec.current.bannedWords || ["wire transfer only", "urgent distress", "crypto only"]).map((word) => (
                            <span
                              key={word}
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] px-2.5 py-1 text-xs text-[var(--lodale-ink)]"
                            >
                              <span>{word}</span>
                              <button
                                type="button"
                                aria-label={`Remove ${word}`}
                                onClick={() => {
                                  const next = (currentSec.current.bannedWords || ["wire transfer only", "urgent distress", "crypto only"]).filter((w) => w !== word);
                                  updateDraftField("bannedWords", next);
                                }}
                                className="text-[var(--lodale-ink-muted)] hover:text-[var(--lodale-danger)] cursor-pointer"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <Input
                            id="as-banned-add"
                            value={bannedInput}
                            onChange={(e) => setBannedInput(e.target.value)}
                            placeholder="Add banned phrase..."
                          />
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              const w = bannedInput.trim();
                              if (!w) return;
                              const prevList = currentSec.current.bannedWords || ["wire transfer only", "urgent distress", "crypto only"];
                              if (!prevList.includes(w)) updateDraftField("bannedWords", [...prevList, w]);
                              setBannedInput("");
                            }}
                          >
                            <Plus className="h-3.5 w-3.5" /> Add
                          </Button>
                        </div>
                      </div>
                    </>
                  )}
                  {tab === "verification" && (
                    <>
                      <Input id="as-nin" label="Max NIN Lookups / Day / Device" type="number" value={currentSec.current.maxNinLookupsPerDay || 3} onChange={(e) => updateDraftField("maxNinLookupsPerDay", Number(e.target.value))} />
                      <Input id="as-exp" label="Auto-expire unreviewed documents (days)" type="number" value={currentSec.current.docExpiryDays || 14} onChange={(e) => updateDraftField("docExpiryDays", Number(e.target.value))} />
                      <Switch checked={Boolean(currentSec.current.allowAlternativeId)} onChange={(v) => updateDraftField("allowAlternativeId", v)} label="Allow foreign-resident alternative ID" />
                    </>
                  )}
                  {tab === "fees" && (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-3 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[var(--lodale-ink)]">Active Fee Policy</span>
                          <Badge variant="info">Version {currentSec.current.version || 1}</Badge>
                        </div>
                        <span className="text-[var(--lodale-ink-muted)]">
                          Any approved change increments the fee version and requires all landlords to re-accept the fee disclaimer on next action.
                        </span>
                      </div>

                      {currentSec.pendingChange && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--lodale-warning)]/40 bg-[var(--lodale-warning-soft)] p-3.5 text-xs">
                          <div>
                            <p className="font-semibold text-[var(--lodale-warning)]">
                              Pending change awaiting second admin approval
                            </p>
                            <p className="text-[var(--lodale-ink-muted)] mt-0.5">
                              Proposed fee: {((Number(currentSec.pendingChange.value?.platform_fee_bps ?? 300)) / 100).toFixed(2)}% ({currentSec.pendingChange.value?.platform_fee_bps ?? 300} bps) · Bearer: {currentSec.pendingChange.value?.paystack_fee_bearer || "account"}
                            </p>
                          </div>
                          <Button size="sm" variant="primary" onClick={handleApprovePending}>
                            <Check className="h-3.5 w-3.5" /> Approve as 2nd Admin
                          </Button>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input
                          id="as-fee-pct"
                          label="Platform Fee Percentage (%)"
                          type="number"
                          step="0.01"
                          value={((Number(currentSec.current.platform_fee_bps ?? 300)) / 100).toString()}
                          onChange={(e) => {
                            const pct = Math.max(0, Math.min(100, Number(e.target.value || 0)));
                            updateDraftField("platform_fee_bps", Math.round(pct * 100));
                          }}
                        />
                        <Select
                          id="as-fee-bearer"
                          label="Paystack Processing Fee Bearer"
                          value={currentSec.current.paystack_fee_bearer || "account"}
                          onChange={(e) => updateDraftField("paystack_fee_bearer", e.target.value)}
                          options={[
                            { value: "account", label: "account — Lodale bears Paystack processing fee out of its share" },
                            { value: "subaccount", label: "subaccount — Landlord subaccount bears Paystack processing fee" },
                          ]}
                        />
                      </div>

                      <div className="space-y-2 pt-2 border-t border-[var(--lodale-border)]">
                        <p className="text-xs font-semibold text-[var(--lodale-ink)]">Fee-bearing invoice line types</p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {FEE_LINE_TYPES.map((lt) => {
                            const activeList = Array.isArray(currentSec.current.fee_line_types)
                              ? currentSec.current.fee_line_types
                              : ["rent"];
                            const checked = activeList.includes(lt.id);
                            return (
                              <div key={lt.id} className="rounded-[10px] border border-[var(--lodale-border)] px-3 py-2">
                                <Checkbox
                                  checked={checked}
                                  onChange={() => {
                                    const nextList = checked
                                      ? activeList.filter((x) => x !== lt.id)
                                      : [...activeList, lt.id];
                                    updateDraftField("fee_line_types", nextList);
                                  }}
                                  label={lt.label}
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-[var(--lodale-border)]">
                        <label htmlFor="as-fee-disclosure" className="block text-xs font-semibold text-[var(--lodale-ink)]">
                          Landlord Fee Disclosure Template (pending legal review)
                        </label>
                        <textarea
                          id="as-fee-disclosure"
                          rows={4}
                          value={currentSec.current.disclosure_template || DEFAULT_FEES_SETTING.disclosure_template}
                          onChange={(e) => updateDraftField("disclosure_template", e.target.value)}
                          className="w-full rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-bg)] p-3 text-xs text-[var(--lodale-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)]"
                        />
                        <div className="rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-3 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--lodale-ink-muted)]">
                              Live Disclosure Preview
                            </span>
                            <Badge variant="neutral">Pending legal review</Badge>
                          </div>
                          <p className="text-xs text-[var(--lodale-ink)] whitespace-pre-line">
                            {renderDisclosurePreview(
                              currentSec.current.platform_fee_bps ?? 300,
                              currentSec.current.disclosure_template
                            )}
                          </p>
                        </div>
                      </div>
                    </>
                  )}
                  {tab === "paymentPartner" && (
                    <>
                      <div className="rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-3.5 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--lodale-ink)]">Runtime Payment Status</span>
                          <Badge variant={serverHealth?.paystack?.configured ? "verified" : "warning"}>
                            {serverHealth?.paystack?.configured
                              ? `Paystack ${serverHealth.paystack.mode || "configured"}`
                              : "Paystack not configured"}
                          </Badge>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[var(--lodale-ink-muted)]">
                          <div>
                            <span className="block text-[11px]">Backend provider</span>
                            <span className="font-semibold text-[var(--lodale-ink)]">
                              {serverHealth?.payments || "checking..."}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[11px]">Frontend provider</span>
                            <span className="font-semibold text-[var(--lodale-ink)]">{PAYMENTS_PROVIDER}</span>
                          </div>
                          <div>
                            <span className="block text-[11px]">Identity provider</span>
                            <span className="font-semibold text-[var(--lodale-ink)]">
                              {serverHealth?.identity || "checking..."}
                            </span>
                          </div>
                        </div>
                      </div>
                      <Input id="as-pp" label="Active Payment Partner" value={currentSec.current.provider || "Paystack Nigeria"} onChange={(e) => updateDraftField("provider", e.target.value)} />
                      <div className="flex flex-wrap items-end gap-3">
                        <div className="flex-1 min-w-[180px]">
                          <Input id="as-sw" label="Settlement Window (hours)" type="number" value={currentSec.current.settlementWindowHours || 24} onChange={(e) => updateDraftField("settlementWindowHours", Number(e.target.value))} />
                        </div>
                        <Button
                          variant="secondary"
                          loading={healthLoading}
                          onClick={() => loadServerHealth(true)}
                        >
                          Test Connection
                        </Button>
                      </div>
                    </>
                  )}
                  {tab === "templatesLegal" && (
                    <>
                      <Input id="as-ef" label="Notification Email Footer" value={currentSec.current.emailFooter || ""} onChange={(e) => updateDraftField("emailFooter", e.target.value)} />
                      <Input id="as-sms" label="SMS Sender ID" value={currentSec.current.smsSenderId || ""} onChange={(e) => updateDraftField("smsSenderId", e.target.value)} />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input id="as-tv" label="Terms Version" value={currentSec.current.termsVersion || "v2.4"} onChange={(e) => updateDraftField("termsVersion", e.target.value)} />
                        <Input id="as-nd" label="Default Notice Days" type="number" value={currentSec.current.noticeDaysDefault || 30} onChange={(e) => updateDraftField("noticeDaysDefault", Number(e.target.value))} />
                      </div>
                      <div className="flex flex-wrap gap-2 pt-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setLegalDraft(currentSec.current.termsBody || "Lodale Platform Terms of Service (Nigeria Residential Rentals)...");
                            setLegalModal("Terms of Service");
                          }}
                        >
                          Edit & Publish Terms
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setLegalDraft(currentSec.current.privacyBody || "Lodale NDPR Privacy Policy & Data Retention Schedule...");
                            setLegalModal("Privacy Policy");
                          }}
                        >
                          Edit & Publish Privacy
                        </Button>
                      </div>
                    </>
                  )}
                  {tab === "adminRoles" && (
                    <>
                      <Switch checked={Boolean(currentSec.current.requireDualApprovalForRiskyChanges)} onChange={(v) => updateDraftField("requireDualApprovalForRiskyChanges", v)} label="Require second admin approval for risky changes" />
                      <Switch checked={Boolean(currentSec.current.twoFactorRequired)} onChange={(v) => updateDraftField("twoFactorRequired", v)} label="Require 2FA for all admins" />
                      <div className="pt-3 border-t border-[var(--lodale-border)] space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-semibold text-[var(--lodale-ink)]">Admin Roster</p>
                          <Button size="sm" variant="secondary" onClick={() => setInviteOpen(true)}>
                            <Plus className="h-3.5 w-3.5" /> Invite Admin
                          </Button>
                        </div>
                        <div className="divide-y divide-[var(--lodale-border)] rounded-[12px] border border-[var(--lodale-border)] px-3">
                          {adminRoster.length === 0 ? (
                            <p className="py-3 text-xs text-[var(--lodale-ink-muted)]">No admin accounts found.</p>
                          ) : (
                            adminRoster.map((adm) => (
                              <div key={adm.id || adm.email} className="flex items-center justify-between py-2.5 text-xs">
                                <div>
                                  <p className="font-semibold text-[var(--lodale-ink)]">
                                    {[adm.first_name, adm.last_name].filter(Boolean).join(" ") || adm.email}
                                  </p>
                                  <p className="text-[var(--lodale-ink-muted)]">{adm.email}</p>
                                </div>
                                <Badge variant="info" className="capitalize">
                                  {adm.admin_role_level || "admin"}
                                </Badge>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </>
                  )}

                  <div className="flex justify-end pt-2">
                    <Button onClick={handleSave}>Save Changes</Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle>Version History</CardTitle></CardHeader>
                <CardContent>
                  {(currentSec.versions || []).length === 0 ? (
                    <p className="text-xs text-[var(--lodale-ink-muted)]">No previous versions recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-[var(--lodale-border)]">
                      {currentSec.versions.map((v) => (
                        <div key={v.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <span>{v.savedAt} · <Badge variant="neutral">{v.status}</Badge></span>
                          <Button size="sm" variant="ghost" onClick={() => handleRollback(v.id)}>
                            <RotateCcw className="h-3.5 w-3.5" /> Rollback
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={Boolean(pendingTab)}
        onClose={() => setPendingTab(null)}
        onConfirm={() => {
          const next = pendingTab;
          setPendingTab(null);
          if (next) applyTab(next);
        }}
        title="Discard unsaved changes?"
        message="You have unsaved changes on this settings tab. Switching tabs will discard them."
        confirmLabel="Discard changes"
      />

      <Modal
        isOpen={Boolean(legalModal)}
        onClose={() => setLegalModal(null)}
        title={`Edit ${legalModal || ""}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setLegalModal(null)}>Cancel</Button>
            <Button
              onClick={() => {
                const key = legalModal === "Terms of Service" ? "termsBody" : "privacyBody";
                updateDraftField(key, legalDraft);
                setLegalModal(null);
                triggerToast(`${legalModal} updated. Click Save Changes to publish version.`, "info");
              }}
            >
              Publish Draft
            </Button>
          </>
        }
      >
        <textarea
          value={legalDraft}
          onChange={(e) => setLegalDraft(e.target.value)}
          rows={8}
          className="w-full rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-bg)] p-3 text-sm text-[var(--lodale-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)]"
        />
      </Modal>

      <Modal
        isOpen={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Admin"
        footer={
          <>
            <Button variant="secondary" onClick={() => setInviteOpen(false)}>Cancel</Button>
            <Button
              loading={invitingAdmin}
              onClick={async () => {
                if (!inviteEmail.trim() || !inviteFirstName.trim() || !inviteLastName.trim()) {
                  triggerToast("Enter first name, last name, and work email.", "error");
                  return;
                }
                setInvitingAdmin(true);
                try {
                  await apiClient("/admin/admins/invite", {
                    method: "POST",
                    body: {
                      email: inviteEmail.trim(),
                      firstName: inviteFirstName.trim(),
                      lastName: inviteLastName.trim(),
                      roleLevel: inviteRole,
                    },
                  });
                  setInviteEmail("");
                  setInviteFirstName("");
                  setInviteLastName("");
                  setInviteOpen(false);
                  loadAdminRoster();
                  triggerToast("Admin invitation sent.", "success");
                } catch (e) {
                  triggerToast(e.message || "Failed to invite admin.", "error");
                } finally {
                  setInvitingAdmin(false);
                }
              }}
            >
              Send Invite
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input id="inv-adm-fn" label="First Name" value={inviteFirstName} onChange={(e) => setInviteFirstName(e.target.value)} placeholder="Amina" />
            <Input id="inv-adm-ln" label="Last Name" value={inviteLastName} onChange={(e) => setInviteLastName(e.target.value)} placeholder="Bello" />
          </div>
          <Input id="inv-adm-email" label="Work Email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="auditor@lodale.ng" />
          <Select
            id="inv-adm-role"
            label="Role Level"
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value)}
            options={[
              { value: "senior", label: "Senior Admin" },
              { value: "support", label: "Support Admin" },
            ]}
          />
        </div>
      </Modal>
      <NotificationPreferencesPanel />
    </div>
  );
}
