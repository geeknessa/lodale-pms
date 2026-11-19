import { useCallback, useEffect, useMemo, useState } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  errorMessage,
  formatDate,
  Input,
  PageHeader,
  SkeletonTable,
  Table,
  Tabs,
} from "../../components/ui";
import { adminService } from "../../services/adminService";
import { recordAuditLog } from "../../services/mock/adminStore";
import { triggerToast } from "../../context/ToastContext";

function daysLeftOf30(deletedAt) {
  if (!deletedAt) return 30;
  const elapsed = Math.floor((Date.now() - new Date(deletedAt).getTime()) / 86400000);
  return Math.max(0, 30 - elapsed);
}

export default function AdminRecycleBin({ embedded = false }) {
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("users");
  const [bin, setBin] = useState({ deletedUsers: [], deletedProperties: [], deletedListings: [], deletedDocuments: [] });

  const [purgeTarget, setPurgeTarget] = useState(null);
  const [purgeReason, setPurgeReason] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const res = await adminService.getRecycleBinItems();
      setBin({
        deletedUsers: res?.deletedUsers || [],
        deletedProperties: res?.deletedProperties || [],
        deletedListings: res?.deletedListings || [],
        deletedDocuments: res?.deletedDocuments || [],
      });
    } catch (e) {
      setErr(errorMessage(e, "Unable to load Recycle Bin."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const rows = useMemo(() => {
    const mapRow = (item, type, label) => ({
      id: item.id,
      type,
      name: label,
      deletedBy: item.deleted_by || "Admin",
      deletedAt: item.deleted_at || item.updated_at,
      daysLeft: daysLeftOf30(item.deleted_at || item.updated_at),
    });
    if (tab === "users") return bin.deletedUsers.map((u) => mapRow(u, "user", u.email || `${u.first_name || ""} ${u.last_name || ""}`));
    if (tab === "properties") return bin.deletedProperties.map((p) => mapRow(p, "property", p.title || "Property"));
    if (tab === "listings") return bin.deletedListings.map((l) => mapRow(l, "listing", l.title || "Listing"));
    return bin.deletedDocuments.map((d) => mapRow(d, "document", d.name || "Document"));
  }, [bin, tab]);

  const handleRestore = async (row) => {
    try {
      await adminService.restoreRecycleBinItem(row.type, row.id);
      recordAuditLog({ action: `Restore ${row.type} from Recycle Bin`, target: row.name });
      triggerToast(`${row.name} restored.`, "success");
      loadData();
    } catch (e) {
      triggerToast(errorMessage(e, "Failed to restore item."), "error");
    }
  };

  const handlePurge = () => {
    if (!purgeTarget) return;
    recordAuditLog({
      action: `Permanently delete ${purgeTarget.type}`,
      target: purgeTarget.name,
      reason: purgeReason.trim() || "Retention purge",
    });
    triggerToast(`${purgeTarget.name} permanently deleted. Financial records remain preserved.`, "info");
    setPurgeTarget(null);
    setPurgeReason("");
    loadData();
  };

  return (
    <div className="space-y-6">
      {!embedded && (
        <PageHeader
          title="Recycle Bin"
          description="Soft-deleted items are retained for 30 days. Financial records are never purged."
        />
      )}

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "users", label: "Users", count: bin.deletedUsers.length },
          { id: "properties", label: "Properties", count: bin.deletedProperties.length },
          { id: "listings", label: "Listings", count: bin.deletedListings.length },
          { id: "documents", label: "Documents", count: bin.deletedDocuments.length },
        ]}
      />

      {err && (
        <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--lodale-danger)]">{err}</p>
            <Button size="sm" variant="secondary" onClick={loadData}>Retry</Button>
          </div>
        </Card>
      )}

      {loading ? (
        <SkeletonTable rows={5} />
      ) : rows.length === 0 ? (
        <EmptyState icon={Trash2} title="Recycle Bin is empty" text={`No deleted ${tab} at the moment.`} />
      ) : (
        <Table
          data={rows}
          columns={[
            { key: "name", label: "Item", sortable: true },
            { key: "deletedBy", label: "Deleted By" },
            { key: "deletedAt", label: "Deleted", render: (r) => (r.deletedAt ? formatDate(r.deletedAt) : "—") },
            { key: "daysLeft", label: "Days Left", render: (r) => <Badge variant={r.daysLeft <= 5 ? "danger" : "neutral"}>{r.daysLeft}d of 30</Badge> },
          ]}
          rowActions={(r) => (
            <div className="inline-flex gap-1">
              <Button size="sm" variant="secondary" onClick={() => handleRestore(r)}>
                <RotateCcw className="h-3.5 w-3.5" /> Restore
              </Button>
              <Button size="sm" variant="danger" onClick={() => setPurgeTarget(r)}>
                Delete permanently
              </Button>
            </div>
          )}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(purgeTarget)}
        onClose={() => setPurgeTarget(null)}
        onConfirm={handlePurge}
        title={`Permanently Delete ${purgeTarget?.name || ""}`}
        message="This cannot be undone. Financial records are never purged. Type DELETE to confirm."
        requireText="DELETE"
        confirmLabel="Delete Permanently"
      >
        <div className="mt-3">
          <Input id="purge-reason" label="Reason" value={purgeReason} onChange={(e) => setPurgeReason(e.target.value)} placeholder="GDPR erasure or confirmed spam" />
        </div>
      </ConfirmDialog>
    </div>
  );
}

