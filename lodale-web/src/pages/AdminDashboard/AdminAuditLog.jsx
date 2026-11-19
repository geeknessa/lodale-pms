import { useEffect, useMemo, useState } from "react";
import { Activity, FileSpreadsheet } from "lucide-react";
import {
  Badge,
  Button,
  Drawer,
  EmptyState,
  FilterBar,
  formatDate,
  Input,
  PageHeader,
  PreviewTag,
  Table,
} from "../../components/ui";
import { listAuditLogs, recordAuditLog } from "../../services/mock/adminStore";
import { triggerToast } from "../../context/ToastContext";

function downloadCsv(filename, rows) {
  const esc = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const csv = rows.map((r) => r.map(esc).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminAuditLog() {
  const [logs, setLogs] = useState([]);
  const [whoFilter, setWhoFilter] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [targetFilter, setTargetFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    recordAuditLog({ action: "Viewed Audit Log", target: "AdminAuditLog" });
    setLogs(listAuditLogs());
  }, []);

  const filtered = useMemo(() => {
    const w = whoFilter.trim().toLowerCase();
    const a = actionFilter.trim().toLowerCase();
    const t = targetFilter.trim().toLowerCase();
    return logs.filter((l) => {
      if (w && !String(l.who).toLowerCase().includes(w)) return false;
      if (a && !String(l.action).toLowerCase().includes(a)) return false;
      if (t && !String(l.target).toLowerCase().includes(t)) return false;
      const d = String(l.time || "").slice(0, 10);
      if (dateFrom && d && d < dateFrom) return false;
      if (dateTo && d && d > dateTo) return false;
      return true;
    });
  }, [logs, whoFilter, actionFilter, targetFilter, dateFrom, dateTo]);

  const handleExport = () => {
    recordAuditLog({ action: "Exported Audit Log CSV", target: `${filtered.length} entries` });
    setLogs(listAuditLogs());
    downloadCsv("lodale-audit-log.csv", [
      ["Time", "Who", "Role", "Action", "Target", "Reason", "Device"],
      ...filtered.map((l) => [l.time, l.who, l.role, l.action, l.target, l.reason, l.device]),
    ]);
    triggerToast("Audit log CSV downloaded.", "success");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Log"
        description="Append-only record of sensitive admin actions. Viewing or exporting is also logged."
        actions={
          <div className="flex items-center gap-2">
            <PreviewTag />
            <Button variant="secondary" onClick={handleExport}>
              <FileSpreadsheet className="h-4 w-4" /> Export CSV
            </Button>
          </div>
        }
      />

      <FilterBar>
        <div className="w-full sm:w-40"><Input id="aud-who" label="Who" value={whoFilter} onChange={(e) => setWhoFilter(e.target.value)} placeholder="Admin name..." /></div>
        <div className="w-full sm:w-44"><Input id="aud-act" label="Action" value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} placeholder="Suspend, Approve..." /></div>
        <div className="w-full sm:w-40"><Input id="aud-tgt" label="Target" value={targetFilter} onChange={(e) => setTargetFilter(e.target.value)} placeholder="User, Listing..." /></div>
        <div className="w-full sm:w-36"><Input id="aud-from" label="From" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} /></div>
        <div className="w-full sm:w-36"><Input id="aud-to" label="To" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} /></div>
      </FilterBar>

      {filtered.length === 0 ? (
        <EmptyState icon={Activity} title="No audit entries" text="Admin actions are recorded automatically here." />
      ) : (
        <Table
          data={filtered}
          onRowClick={(l) => setSelected(l)}
          columns={[
            { key: "time", label: "Time", render: (l) => formatDate(l.time) },
            { key: "who", label: "Who" },
            { key: "role", label: "Role", render: (l) => <Badge variant="info">{l.role}</Badge> },
            { key: "action", label: "Action" },
            { key: "target", label: "Target" },
            { key: "reason", label: "Reason", render: (l) => l.reason || "—" },
            { key: "device", label: "Device", render: (l) => <span className="text-xs text-[var(--lodale-ink-muted)] truncate max-w-[140px] block">{l.device}</span> },
          ]}
        />
      )}

      <Drawer
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.action || "Audit Entry"}
        description={`${selected?.who || ""} · ${selected?.time ? formatDate(selected.time) : ""}`}
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <p><strong>Target:</strong> {selected.target}</p>
            {selected.reason && <p><strong>Reason:</strong> {selected.reason}</p>}
            <div>
              <p className="font-semibold mb-1">Before</p>
              <pre className="rounded-[12px] bg-[var(--lodale-surface-muted)] p-3 overflow-x-auto">{JSON.stringify(selected.before, null, 2)}</pre>
            </div>
            <div>
              <p className="font-semibold mb-1">After</p>
              <pre className="rounded-[12px] bg-[var(--lodale-surface-muted)] p-3 overflow-x-auto">{JSON.stringify(selected.after, null, 2)}</pre>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}

