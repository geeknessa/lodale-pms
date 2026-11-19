import { useState } from "react";
import {
  Bell,
  Check,
  CreditCard,
  FileText,
  Megaphone,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Users,
  Wallet,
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

const SECTIONS = [
  { id: "autoApproval", label: "Auto-Approval Rules", icon: Sliders, risky: true },
  { id: "verification", label: "Verification", icon: ShieldCheck, risky: false },
  { id: "paymentPartner", label: "Payment Partner", icon: CreditCard, risky: true },
  { id: "fees", label: "Fees & Plans", icon: Wallet, risky: false },
  { id: "notifications", label: "Notification Templates", icon: Bell, risky: false },
  { id: "legal", label: "Legal Text", icon: FileText, risky: true },
  { id: "adminRoles", label: "Admin Roles & Permissions", icon: Users, risky: false },
  { id: "siteNotices", label: "Site Notices", icon: Megaphone, risky: false },
];

export default function AdminSettings() {
  const [tab, setTab] = useState("autoApproval");
  const [settings, setSettings] = useState(getPlatformSettings);
  const [savedFlag, setSavedFlag] = useState("");

  const currentSec = settings[tab] || { current: {}, versions: [] };
  const sectionMeta = SECTIONS.find((s) => s.id === tab);

  const updateDraftField = (key, val) => {
    setSettings((prev) => ({
      ...prev,
      [tab]: {
        ...prev[tab],
        current: { ...prev[tab].current, [key]: val },
      },
    }));
  };

  const handleSave = () => {
    const next = savePlatformSetting(tab, currentSec.current, "Admin settings update", Boolean(sectionMeta?.risky));
    setSettings(next);
    setSavedFlag(tab);
    triggerToast(
      sectionMeta?.risky ? "Change logged — awaiting second admin approval." : "Platform setting saved.",
      sectionMeta?.risky ? "info" : "success"
    );
  };

  const handleRollback = (versionId) => {
    const next = rollbackPlatformSetting(tab, versionId);
    setSettings(next);
    triggerToast("Rolled back to selected version.", "info");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Settings"
        description="Configure rules, verification policies, templates, and notices with version history and rollback."
        actions={<PreviewTag />}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card padding="p-2" className="lg:col-span-3">
          <nav aria-label="Platform settings" className="flex lg:flex-col gap-1 overflow-x-auto">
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

        <div className="lg:col-span-9 space-y-6">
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
              {tab === "fees" && (
                <p className="text-sm text-[var(--lodale-ink-muted)]">
                  Platform fee is currently <strong>₦0 (0%)</strong> until the revenue model is activated.
                </p>
              )}
              {tab === "notifications" && (
                <>
                  <Input id="as-ef" label="Email Footer" value={currentSec.current.emailFooter || ""} onChange={(e) => updateDraftField("emailFooter", e.target.value)} />
                  <Input id="as-sms" label="SMS Sender ID" value={currentSec.current.smsSenderId || ""} onChange={(e) => updateDraftField("smsSenderId", e.target.value)} />
                </>
              )}
              {tab === "legal" && (
                <>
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
              {tab === "siteNotices" && (
                <>
                  <Input id="as-bn" label="Site Banner Notice" value={currentSec.current.bannerText || ""} onChange={(e) => updateDraftField("bannerText", e.target.value)} placeholder="Scheduled maintenance notice..." />
                  <Switch checked={Boolean(currentSec.current.bannerActive)} onChange={(v) => updateDraftField("bannerActive", v)} label="Show site notice banner" />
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
        </div>
      </div>
    </div>
  );
}
