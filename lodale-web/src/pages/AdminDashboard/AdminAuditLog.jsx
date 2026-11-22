import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, FileSpreadsheet } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  DateRangeFilter,
  Drawer,
  EmptyState,
  errorMessage,
  FilterBar,
  formatDate,
  Input,
  PageHeader,
  SkeletonTable,
  Table,
} from "../../components/ui";
import { apiClient } from "../../lib/apiClient";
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
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selected, setSelected] = useState(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const rows = await apiClient("/admin/audit-log");
      const mapped = (Array.isArray(rows) ? rows : []).map((r) => ({
        id: r.id,
        time: r.created_at,
        who: r.actor_name || r.actor_id || "Admin",
        role: r.actor_role || "admin",
        action: r.action || "",
        target: r.target || "",
        reason: r.reason || "",
        device: r.ip_address || r.user_agent || "Server",
        before: r.before_state || null,
        after: r.after_state || null,
      }));
      setLogs(mapped);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load audit log."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const a = actionFilter.trim().toLowerCase();
    return logs.filter((l) => {
      if (q && !`${l.who || ""} ${l.action || ""} ${l.target || ""} ${l.reason || ""}`.toLowerCase().includes(q)) return false;
      if (a && !String(l.action).toLowerCase().includes(a)) return false;
      const d = String(l.time || "").slice(0, 10);
      if (dateFrom && d && d < dateFrom) return false;
      if (dateTo && d && d > dateTo) return false;
      return true;
    });
  }, [logs, search, actionFilter, dateFrom, dateTo]);

  const handleExport = () => {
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
        description="A permanent record of every sensitive action: who did what, to whom, and when. Entries cannot be edited or deleted."
        actions={
          <Button variant="secondary" onClick={handleExport}>
            <FileSpreadsheet className="h-4 w-4" /> Export CSV
          </Button>
        }
      />

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search admin, action, target, or reason..."
        activeCount={(search ? 1 : 0) + (actionFilter ? 1 : 0) + (dateFrom || dateTo ? 1 : 0)}
        onClear={() => {
          setSearch("");
          setActionFilter("");
          setDateFrom("");
          setDateTo("");
        }}
      >
        <div className="w-full md:w-44">
          <Input id="aud-act" label="Action" value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} placeholder="Suspend, Approve..." />
        </div>
        <div className="w-full md:w-52">
          <DateRangeFilter
            label="Date range"
            from={dateFrom}
            to={dateTo}
            onChange={({ from, to }) => {
              setDateFrom(from);
              setDateTo(to);
            }}
          />
        </div>
      </FilterBar>

      {err && (
        <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--lodale-danger)]">{err}</p>
            <Button size="sm" variant="secondary" onClick={loadLogs}>Retry</Button>
          </div>
        </Card>
      )}

      {loading ? (
        <SkeletonTable rows={6} />
      ) : filtered.length === 0 ? (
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
