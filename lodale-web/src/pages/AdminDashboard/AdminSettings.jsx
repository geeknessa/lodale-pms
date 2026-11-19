import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Check,
  CreditCard,
  FileText,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Trash2,
  Users,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  PageHeader,
  PreviewTag,
  Switch,
} from "../../components/ui";
import {
  getPlatformSettings,
  rollbackPlatformSetting,
  savePlatformSetting,
} from "../../services/mock/adminStore";
import { triggerToast } from "../../context/ToastContext";
import AdminRecycleBin from "./AdminRecycleBin";

const SECTIONS = [
  { id: "autoApproval", label: "Listing rules", icon: Sliders, risky: true },
  { id: "verification", label: "Verification", icon: ShieldCheck, risky: false },
  { id: "paymentPartner", label: "Payment partner", icon: CreditCard, risky: true },
  { id: "templatesLegal", label: "Templates and legal", icon: FileText, risky: true },
  { id: "adminRoles", label: "Admin roles", icon: Users, risky: false },
  { id: "recycleBin", label: "Recycle Bin", icon: Trash2, risky: false },
];

export default function AdminSettings() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") === "recycle-bin" ? "recycleBin" : "autoApproval";
  const [tab, setTab] = useState(initialTab);
  const [settings, setSettings] = useState(getPlatformSettings);
  const [savedFlag, setSavedFlag] = useState("");

  const sectionMeta = SECTIONS.find((s) => s.id === tab);

  const selectTab = (id) => {
    setTab(id);
    setSearchParams(id === "recycleBin" ? { tab: "recycle-bin" } : {});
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

  const handleSave = () => {
    if (tab === "templatesLegal") {
      savePlatformSetting("notifications", settings.notifications?.current || {}, "Templates update", false);
      const next = savePlatformSetting("legal", settings.legal?.current || {}, "Legal update", true);
      setSettings(next);
    } else {
      const next = savePlatformSetting(tab, currentSec.current, "Admin settings update", Boolean(sectionMeta?.risky));
      setSettings(next);
    }
    setSavedFlag(tab);
    triggerToast(
      sectionMeta?.risky ? "Change logged — awaiting second admin approval." : "Platform setting saved.",
      sectionMeta?.risky ? "info" : "success"
    );
  };

  const handleRollback = (versionId) => {
    const targetSec = tab === "templatesLegal" ? "legal" : tab;
    const next = rollbackPlatformSetting(targetSec, versionId);
    setSettings(next);
    triggerToast("Rolled back to selected version.", "info");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Configure listing rules, verification, payment partner, templates, admin roles, and recycle bin."
        actions={<PreviewTag />}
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
                  className={`flex min-h-[44px] items-center gap-2.5 rounded-[12px] px-3 py-2 text-sm font-medium whitespace-nowrap cursor-pointer ${
                    tab === s.id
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
                    </>
                  )}
                  {tab === "verification" && (
                    <>
                      <Input id="as-nin" label="Max NIN Lookups / Day / Device" type="number" value={currentSec.current.maxNinLookupsPerDay || 3} onChange={(e) => updateDraftField("maxNinLookupsPerDay", Number(e.target.value))} />
                      <Switch checked={Boolean(currentSec.current.allowAlternativeId)} onChange={(v) => updateDraftField("allowAlternativeId", v)} label="Allow foreign-resident alternative ID" />
                    </>
                  )}
                  {tab === "paymentPartner" && (
                    <>
                      <Input id="as-pp" label="Active Payment Partner" value={currentSec.current.provider || ""} onChange={(e) => updateDraftField("provider", e.target.value)} />
                      <Input id="as-sw" label="Settlement Window (hours)" type="number" value={currentSec.current.settlementWindowHours || 24} onChange={(e) => updateDraftField("settlementWindowHours", Number(e.target.value))} />
                    </>
                  )}
                  {tab === "templatesLegal" && (
                    <>
                      <Input id="as-ef" label="Notification Email Footer" value={currentSec.current.emailFooter || ""} onChange={(e) => updateDraftField("emailFooter", e.target.value)} />
                      <Input id="as-sms" label="SMS Sender ID" value={currentSec.current.smsSenderId || ""} onChange={(e) => updateDraftField("smsSenderId", e.target.value)} />
                      <Input id="as-tv" label="Terms Version" value={currentSec.current.termsVersion || ""} onChange={(e) => updateDraftField("termsVersion", e.target.value)} />
                      <Input id="as-nd" label="Default Notice Days" type="number" value={currentSec.current.noticeDaysDefault || 30} onChange={(e) => updateDraftField("noticeDaysDefault", Number(e.target.value))} />
                    </>
                  )}
                  {tab === "adminRoles" && (
                    <>
                      <Switch checked={Boolean(currentSec.current.requireDualApprovalForRiskyChanges)} onChange={(v) => updateDraftField("requireDualApprovalForRiskyChanges", v)} label="Require second admin approval for risky changes" />
                      <Switch checked={Boolean(currentSec.current.twoFactorRequired)} onChange={(v) => updateDraftField("twoFactorRequired", v)} label="Require 2FA for all admins" />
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
    </div>
  );
}
