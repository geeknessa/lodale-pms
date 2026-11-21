import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Download,
  FileSpreadsheet,
  Home,
  Percent,
  Printer,
  Send,
  TrendingUp,
  Wallet,
  Wrench,
} from "lucide-react";
import {
  AreaChart,
  Badge,
  BarChart,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DateRangeFilter,
  DonutChart,
  Drawer,
  EmptyState,
  errorMessage,
  FilterBar,
  formatDate,
  formatNaira,
  PageHeader,
  PreviewTag,
  Select,
  SkeletonCard,
  SkeletonTable,
  StatCard,
  Table,
} from "../../components/ui";
import { propertyService } from "../../services/propertyService";
import { rentService } from "../../services/rentService";
import { leaseService } from "../../services/leaseService";
import { maintenanceService } from "../../services/maintenanceService";
import { sendOverdueReminder } from "../../services/mock/financePerformanceMock";
import { safeGetItem } from "../../utils/safeStorage";
import { triggerToast } from "../../context/ToastContext";

function periodBounds(period, customStart, customEnd) {
  const now = new Date();
  if (period === "this_month") {
    return {
      start: new Date(now.getFullYear(), now.getMonth(), 1),
      end: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59),
      months: 1,
    };
  }
  if (period === "last_3_months") {
    return {
      start: new Date(now.getFullYear(), now.getMonth() - 2, 1),
      end: now,
      months: 3,
    };
  }
  if (period === "custom" && customStart && customEnd) {
    const s = new Date(customStart);
    const e = new Date(customEnd);
    e.setHours(23, 59, 59, 999);
    const months = Math.max(1, (e.getFullYear() - s.getFullYear()) * 12 + (e.getMonth() - s.getMonth()) + 1);
    return { start: s, end: e, months };
  }
  return {
    start: new Date(now.getFullYear(), 0, 1),
    end: new Date(now.getFullYear(), 11, 31, 23, 59, 59),
    months: 12,
  };
}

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

export default function PerformanceOverview() {
  const landlordId = safeGetItem("session", "db_user_id") || safeGetItem("local", "db_user_id");

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [properties, setProperties] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [leases, setLeases] = useState([]);
  const [maintenance, setMaintenance] = useState([]);

  const [period, setPeriod] = useState("this_year");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [propertyFilter, setPropertyFilter] = useState("all");
  const [exportOpen, setExportOpen] = useState(false);

  const [selectedBucket, setSelectedBucket] = useState(null);
  const [sendingReminderId, setSendingReminderId] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [propsRes, invRes, leaseRes, maintRes] = await Promise.all([
        landlordId ? propertyService.getLandlordProperties(landlordId).catch(() => []) : [],
        rentService.getMyInvoices().catch(() => []),
        leaseService.getMyLeases().catch(() => []),
        maintenanceService.getMyRequests().catch(() => []),
      ]);
      setProperties(Array.isArray(propsRes) ? propsRes : propsRes?.properties || []);
      setInvoices(Array.isArray(invRes) ? invRes : invRes?.invoices || []);
      setLeases(Array.isArray(leaseRes) ? leaseRes : leaseRes?.leases || []);
      setMaintenance(Array.isArray(maintRes) ? maintRes : maintRes?.requests || []);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load financial performance."));
    } finally {
      setLoading(false);
    }
  }, [landlordId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const bounds = useMemo(() => periodBounds(period, customStart, customEnd), [period, customStart, customEnd]);

  const filteredProperties = useMemo(
    () => (propertyFilter === "all" ? properties : properties.filter((p) => String(p.id) === String(propertyFilter))),
    [properties, propertyFilter]
  );

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (propertyFilter !== "all" && String(inv.property_id || inv.propertyId || "") !== String(propertyFilter)) {
        return false;
      }
      const refDate = new Date(inv.paid_at || inv.due_date || inv.created_at || Date.now());
      return refDate >= bounds.start && refDate <= bounds.end;
    });
  }, [invoices, propertyFilter, bounds]);

  const filteredMaintenance = useMemo(() => {
    return maintenance.filter((m) => {
      if (propertyFilter !== "all" && String(m.property_id || "") !== String(propertyFilter)) return false;
      const refDate = new Date(m.updated_at || m.created_at || Date.now());
      return refDate >= bounds.start && refDate <= bounds.end;
    });
  }, [maintenance, propertyFilter, bounds]);

  const metrics = useMemo(() => {
    const now = new Date();
    let collected = 0;
    let expected = 0;
    let overdue = 0;
    const ageing = [
      { key: "0-7", name: "0-7 days", value: 0, items: [] },
      { key: "8-30", name: "8-30 days", value: 0, items: [] },
      { key: "30+", name: "Over 30 days", value: 0, items: [] },
    ];

    for (const inv of filteredInvoices) {
      const st = String(inv.status || "").toLowerCase();
      if (st === "void" || st === "cancelled") continue;
      const amt = Number(inv.grand_total ?? inv.amount ?? 0);
      expected += amt;
      if (st === "paid") {
        collected += amt;
      } else {
        const due = inv.due_date ? new Date(inv.due_date) : null;
        if (st === "overdue" || (due && due < now)) {
          overdue += amt;
          const daysLate = due ? Math.max(0, Math.floor((now - due) / 86400000)) : 5;
          const bucketIdx = daysLate <= 7 ? 0 : daysLate <= 30 ? 1 : 2;
          ageing[bucketIdx].value += amt;
          ageing[bucketIdx].items.push({
            id: inv.id,
            tenantId: inv.tenant_id || inv.tenantId,
            tenantName: inv.tenant_name || inv.tenantName || "Tenant",
            propertyTitle: inv.property_title || "Property",
            unitLabel: inv.unit_name || inv.unit_number || "Unit",
            amount: amt,
            dueDate: inv.due_date,
            daysLate,
          });
        }
      }
    }

    let totalUnits = 0;
    let occupiedUnits = 0;
    let vacancyLoss = 0;

    for (const prop of filteredProperties) {
      const units = Array.isArray(prop.units) ? prop.units : [];
      if (units.length > 0) {
        totalUnits += units.length;
        for (const u of units) {
          if (String(u.status || "").toLowerCase() === "occupied") {
            occupiedUnits += 1;
          } else {
            const rent = Number(u.rent_amount || prop.rent_amount || 0);
            const monthly = prop.rent_period === "monthly" ? rent : rent / 12;
            vacancyLoss += Math.round(monthly * bounds.months);
          }
        }
      } else {
        totalUnits += 1;
        const propActiveLease = leases.some(
          (l) => String(l.property_id) === String(prop.id) && ["active", "signed"].includes(String(l.status || "").toLowerCase())
        );
        if (prop.is_occupied || propActiveLease) {
          occupiedUnits += 1;
        } else {
          const rent = Number(prop.rent_amount || 0);
          const monthly = prop.rent_period === "monthly" ? rent : rent / 12;
          vacancyLoss += Math.round(monthly * bounds.months);
        }
      }
    }

    const platformFees = filteredInvoices
      .filter((inv) => String(inv.status || "").toLowerCase() === "paid")
      .reduce((sum, inv) => {
        const amt = Number(inv.grand_total ?? inv.amount ?? 0);
        const fee =
          inv.platform_fee_kobo !== undefined
            ? Number(inv.platform_fee_kobo) / 100
            : inv.lodale_fee !== undefined && Number(inv.lodale_fee) > 0
              ? Number(inv.lodale_fee)
              : Math.round(amt * 0.03);
        return sum + fee;
      }, 0);
    const netAfterFees = Math.max(0, collected - platformFees);
    const maintenanceExpenses = filteredMaintenance.reduce(
      (sum, m) => sum + Number(m.actual_cost ?? m.estimated_cost ?? m.cost ?? 0),
      0
    );
    const collectionRate = expected > 0 ? Math.round((collected / expected) * 100) : 0;
    const occupancyRate = totalUnits > 0 ? Math.round((occupiedUnits / totalUnits) * 100) : 0;

    return {
      collected,
      platformFees,
      netAfterFees,
      expected,
      collectionRate,
      overdue,
      occupancyRate,
      occupiedUnits,
      vacantUnits: Math.max(0, totalUnits - occupiedUnits),
      vacancyLoss,
      maintenanceExpenses,
      netIncome: netAfterFees - maintenanceExpenses,
      ageing,
    };
  }, [filteredInvoices, filteredProperties, filteredMaintenance, leases, bounds.months]);

  const monthlySeries = useMemo(() => {
    const map = new Map();
    for (const inv of filteredInvoices) {
      const st = String(inv.status || "").toLowerCase();
      if (st === "void" || st === "cancelled") continue;
      const d = new Date(inv.due_date || inv.created_at || Date.now());
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          name: d.toLocaleString("en-NG", { month: "short" }),
          collected: 0,
          expected: 0,
        });
      }
      const row = map.get(key);
      const amt = Number(inv.grand_total ?? inv.amount ?? 0);
      row.expected += amt;
      if (st === "paid") row.collected += amt;
    }
    return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
  }, [filteredInvoices]);

  const propertyLeague = useMemo(() => {
    return filteredProperties.map((prop) => {
      const propInvs = filteredInvoices.filter(
        (i) => String(i.property_id || i.propertyId || "") === String(prop.id) && String(i.status || "").toLowerCase() !== "void"
      );
      const expected = propInvs.reduce((s, i) => s + Number(i.grand_total ?? i.amount ?? 0), 0);
      const income = propInvs
        .filter((i) => String(i.status || "").toLowerCase() === "paid")
        .reduce((s, i) => s + Number(i.grand_total ?? i.amount ?? 0), 0);
      const rate = expected > 0 ? Math.round((income / expected) * 100) : 0;
      const units = Array.isArray(prop.units) ? prop.units : [];
      const occ = units.length
        ? Math.round((units.filter((u) => String(u.status || "").toLowerCase() === "occupied").length / units.length) * 100)
        : prop.is_occupied ? 100 : 0;
      const openIssues = filteredMaintenance.filter(
        (m) => String(m.property_id) === String(prop.id) && !["resolved", "cancelled"].includes(String(m.status || "").toLowerCase())
      ).length;
      return {
        id: prop.id,
        name: prop.title || "Property",
        income,
        collectionRate: rate,
        occupancy: occ,
        openIssues,
      };
    });
  }, [filteredProperties, filteredInvoices, filteredMaintenance]);

  const occupancyDonut = useMemo(() => {
    if (metrics.occupiedUnits + metrics.vacantUnits === 0) return [];
    return [
      { name: "Occupied", value: metrics.occupiedUnits },
      { name: "Vacant", value: metrics.vacantUnits },
    ];
  }, [metrics.occupiedUnits, metrics.vacantUnits]);

  const handleExportCsv = () => {
    setExportOpen(false);
    downloadCsv("lodale-performance-overview.csv", [
      ["Property", "Income (NGN)", "Collection Rate (%)", "Occupancy (%)", "Open Issues"],
      ...propertyLeague.map((r) => [r.name, r.income, r.collectionRate, r.occupancy, r.openIssues]),
    ]);
    triggerToast("Performance CSV downloaded.", "success");
  };

  const handleExportPdf = () => {
    setExportOpen(false);
    window.print();
  };

  const handleSendReminder = async (item) => {
    setSendingReminderId(String(item.id));
    try {
      await sendOverdueReminder({
        tenantId: item.tenantId,
        tenantName: item.tenantName,
        invoiceId: item.id,
        bucket: selectedBucket?.name,
      });
      triggerToast(`Reminder queued for ${item.tenantName}.`, "success");
    } catch (e) {
      triggerToast(errorMessage(e, "Failed to send reminder."), "error");
    } finally {
      setSendingReminderId("");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Performance Overview"
        description="Portfolio collection rate, income breakdown, overdue ageing, and occupancy health."
        actions={
          <div className="relative no-print">
            <Button variant="secondary" onClick={() => setExportOpen((o) => !o)}>
              <Download className="h-4 w-4" />
              Export
            </Button>
            {exportOpen && (
              <div className="absolute right-0 mt-2 w-48 rounded-[14px] border border-[var(--lodale-border)] bg-[var(--lodale-surface)] p-1.5 shadow-lg z-20">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-sm text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)] cursor-pointer"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-sm text-[var(--lodale-ink)] hover:bg-[var(--lodale-surface-muted)] cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  Print / Save PDF
                </button>
              </div>
            )}
          </div>
        }
      />

      <FilterBar
        className="no-print"
        activeCount={(period !== "this_month" ? 1 : 0) + (propertyFilter !== "all" ? 1 : 0)}
        onClear={() => {
          setPeriod("this_month");
          setPropertyFilter("all");
          setCustomStart("");
          setCustomEnd("");
        }}
      >
        <div className="w-full md:w-44">
          <Select
            id="perf-period"
            label="Period"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            options={[
              { value: "this_month", label: "This Month" },
              { value: "last_3_months", label: "Last 3 Months" },
              { value: "this_year", label: "This Year" },
              { value: "custom", label: "Custom" },
            ]}
          />
        </div>
        {period === "custom" && (
          <div className="w-full md:w-52">
            <DateRangeFilter
              label="Custom range"
              from={customStart}
              to={customEnd}
              onChange={({ from, to }) => {
                setCustomStart(from);
                setCustomEnd(to);
              }}
            />
          </div>
        )}
        <div className="w-full md:w-52">
          <Select
            id="perf-property"
            label="Property"
            value={propertyFilter}
            onChange={(e) => setPropertyFilter(e.target.value)}
            options={[
              { value: "all", label: "All Properties" },
              ...properties.map((p) => ({ value: String(p.id), label: p.title || "Property" })),
            ]}
          />
        </div>
        <div className="w-full md:w-48">
          <Select
            id="perf-manager"
            label="Manager"
            value="all"
            disabled
            onChange={() => { }}
            options={[{ value: "all", label: "No managers yet" }]}
          />
        </div>
      </FilterBar>

      {err && (
        <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-[var(--lodale-danger)]">{err}</p>
            <Button size="sm" variant="secondary" onClick={loadData}>Retry</Button>
          </div>
        </Card>
      )}

      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
          <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-6">
          <StatCard icon={Wallet} label="Rent Collected" value={formatNaira(metrics.collected)} state="success" />
          <StatCard icon={Percent} label="Platform fees" value={formatNaira(metrics.platformFees)} state="warning" />
          <StatCard icon={TrendingUp} label="Net after fees" value={formatNaira(metrics.netAfterFees)} state="success" />
          <StatCard icon={BarChart3} label="Rent Expected" value={formatNaira(metrics.expected)} state="info" />
          <StatCard icon={Percent} label="Collection Rate" value={`${metrics.collectionRate}%`} state={metrics.collectionRate >= 80 ? "success" : "warning"} />
          <StatCard icon={AlertTriangle} label="Outstanding & Overdue" value={formatNaira(metrics.overdue)} state={metrics.overdue > 0 ? "danger" : "neutral"} />
          <StatCard icon={Home} label="Occupancy Rate" value={`${metrics.occupancyRate}%`} state="info" />
          <StatCard icon={Building2} label="Vacancy Loss" value={formatNaira(metrics.vacancyLoss)} state="warning" />
          <StatCard icon={Wrench} label="Maintenance Expenses" value={formatNaira(metrics.maintenanceExpenses)} state="neutral" />
          <StatCard icon={TrendingUp} label="Net Income" value={formatNaira(metrics.netIncome)} state={metrics.netIncome >= 0 ? "success" : "danger"} />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Collected vs Expected by Month</CardTitle>
          </CardHeader>
          <CardContent>
            {monthlySeries.length > 0 ? (
              <AreaChart
                data={monthlySeries}
                series={[
                  { key: "collected", label: "Collected", color: "var(--lodale-primary)" },
                  { key: "expected", label: "Expected", color: "var(--lodale-info)" },
                ]}
              />
            ) : (
              <EmptyState icon={BarChart3} title="No monthly data" text="Issued invoices and rent payments will chart here." />
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Occupancy Snapshot</CardTitle>
          </CardHeader>
          <CardContent>
            {occupancyDonut.length > 0 ? (
              <div className="space-y-3">
                <DonutChart data={occupancyDonut} />
                <div className="flex items-center justify-center gap-4 text-xs text-[var(--lodale-ink-muted)]">
                  <span>Occupied: <strong className="text-[var(--lodale-ink)]">{metrics.occupiedUnits}</strong></span>
                  <span>Vacant: <strong className="text-[var(--lodale-ink)]">{metrics.vacantUnits}</strong></span>
                </div>
              </div>
            ) : (
              <EmptyState icon={Home} title="No units yet" text="Add a property to track portfolio occupancy." />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Income by Property</CardTitle>
          </CardHeader>
          <CardContent>
            {propertyLeague.some((p) => p.income > 0) ? (
              <BarChart
                data={propertyLeague.slice(0, 8)}
                xKey="name"
                series={[{ key: "income", label: "Collected", color: "var(--lodale-primary)" }]}
              />
            ) : (
              <EmptyState icon={Building2} title="No property income" text="Collected rent per property will appear here." />
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Overdue Ageing Buckets</CardTitle>
              <p className="text-xs text-[var(--lodale-ink-muted)] mt-0.5">Click a bar to view tenants and send reminders</p>
            </div>
            <PreviewTag />
          </CardHeader>
          <CardContent>
            {metrics.ageing.some((b) => b.value > 0) ? (
              <BarChart
                data={metrics.ageing}
                series={[{ key: "value", label: "Overdue", color: "var(--lodale-danger)" }]}
                onBarClick={(bucket) => bucket && setSelectedBucket(bucket)}
              />
            ) : (
              <EmptyState icon={AlertTriangle} title="No overdue balances" text="Tenants are up to date on rent." />
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Property League Table</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <SkeletonTable rows={4} />
          ) : propertyLeague.length === 0 ? (
            <EmptyState icon={Building2} title="No properties in portfolio" text="Add a property to compare performance." />
          ) : (
            <Table
              data={propertyLeague}
              columns={[
                { key: "name", label: "Property", sortable: true },
                { key: "income", label: "Income", numeric: true, sortable: true, render: (r) => formatNaira(r.income) },
                { key: "collectionRate", label: "Collection Rate", numeric: true, sortable: true, render: (r) => `${r.collectionRate}%` },
                { key: "occupancy", label: "Occupancy", numeric: true, sortable: true, render: (r) => `${r.occupancy}%` },
                {
                  key: "openIssues",
                  label: "Open Issues",
                  numeric: true,
                  sortable: true,
                  render: (r) => <Badge variant={r.openIssues > 0 ? "warning" : "neutral"}>{r.openIssues}</Badge>,
                },
              ]}
            />
          )}
        </CardContent>
      </Card>

      <Drawer
        isOpen={Boolean(selectedBucket)}
        onClose={() => setSelectedBucket(null)}
        title={`Overdue ${selectedBucket?.name || ""}`}
        description="Tenants with overdue invoices in this ageing bucket."
      >
        {selectedBucket?.items?.length ? (
          <div className="space-y-3">
            {selectedBucket.items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-[14px] border border-[var(--lodale-border)] p-3.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--lodale-ink)] truncate">{item.tenantName}</p>
                  <p className="text-xs text-[var(--lodale-ink-muted)] truncate">
                    {item.propertyTitle} · {item.unitLabel} · Due {item.dueDate ? formatDate(item.dueDate) : "—"} ({item.daysLate}d late)
                  </p>
                  <p className="text-sm font-bold text-[var(--lodale-danger)] tabular-nums mt-1">{formatNaira(item.amount)}</p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={sendingReminderId === String(item.id)}
                  onClick={() => handleSendReminder(item)}
                >
                  <Send className="h-3.5 w-3.5" />
                  Send reminder
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon={AlertTriangle} title="No tenants in this bucket" text="No overdue invoices fall into this range." />
        )}
      </Drawer>
    </div>
  );
}

