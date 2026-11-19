import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, Edit, Eye, Home, LayoutGrid, List, Plus, Trash2, UserCheck } from "lucide-react";
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  errorMessage,
  FilterBar,
  formatNaira,
  PageHeader,
  PreviewTag,
  Select,
  SkeletonCard,
  StatusChip,
  Table,
} from "../../components/ui";
import { propertyService } from "../../services/propertyService";
import { safeGetItem } from "../../utils/safeStorage";
import { triggerToast } from "../../context/ToastContext";

function statusMeta(status = "") {
  const s = String(status).toLowerCase();
  if (s === "approved" || s === "active" || s === "live") return { status: "verified", label: "Live" };
  if (s === "pending" || s === "pending_review" || s === "in_review") return { status: "pending", label: "In review" };
  return { status: "neutral", label: "Draft" };
}

function occupancyText(prop) {
  const units = Array.isArray(prop.units) ? prop.units : [];
  if (units.length > 0) {
    const occ = units.filter((u) => String(u.status).toLowerCase() === "occupied").length;
    return `${occ} of ${units.length} units occupied`;
  }
  return prop.is_occupied ? "1 of 1 unit occupied" : "0 of 1 unit occupied";
}

export default function LandlordProperties({ managerMode = false } = {}) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [properties, setProperties] = useState([]);
  const [viewMode, setViewMode] = useState("grid");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [cityFilter, setCityFilter] = useState("all");
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiving, setArchiving] = useState(false);

  const landlordId = safeGetItem("session", "db_user_id") || safeGetItem("local", "db_user_id");

  const loadProperties = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const res = landlordId ? await propertyService.getLandlordProperties(landlordId) : [];
      setProperties(Array.isArray(res) ? res : res?.properties || []);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load your properties."));
    } finally {
      setLoading(false);
    }
  }, [landlordId]);

  useEffect(() => {
    loadProperties();
  }, [loadProperties]);

  const cities = useMemo(() => {
    const set = new Set(properties.map((p) => p.city).filter(Boolean));
    return ["all", ...Array.from(set)];
  }, [properties]);

  const types = useMemo(() => {
    const set = new Set(properties.map((p) => p.property_type).filter(Boolean));
    return ["all", ...Array.from(set)];
  }, [properties]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return properties.filter((p) => {
      if (q && !`${p.title} ${p.address_line1} ${p.city}`.toLowerCase().includes(q)) return false;
      if (statusFilter !== "all" && statusMeta(p.status).label.toLowerCase() !== statusFilter) return false;
      if (typeFilter !== "all" && p.property_type !== typeFilter) return false;
      if (cityFilter !== "all" && p.city !== cityFilter) return false;
      return true;
    });
  }, [properties, search, statusFilter, typeFilter, cityFilter]);

  const handleArchive = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    try {
      await propertyService.deleteProperty(archiveTarget.id);
      setProperties((prev) => prev.filter((p) => p.id !== archiveTarget.id));
      triggerToast("Property archived.", "success");
    } catch (e) {
      triggerToast(errorMessage(e, "Failed to archive property."), "error");
    } finally {
      setArchiving(false);
      setArchiveTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Properties"
        description="Manage your rental buildings, units, occupancy, and listing status."
        actions={
          <Button onClick={() => navigate("/dashboard/landlord/add-property")}>
            <Plus className="h-4 w-4" />
            <span>Add Property</span>
          </Button>
        }
      />

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by property name or address..."
        activeCount={(search ? 1 : 0) + (statusFilter !== "all" ? 1 : 0) + (typeFilter !== "all" ? 1 : 0) + (cityFilter !== "all" ? 1 : 0)}
        onClear={() => {
          setSearch("");
          setStatusFilter("all");
          setTypeFilter("all");
          setCityFilter("all");
        }}
      >
        <div className="w-full md:w-36">
          <Select
            id="prop-status-filter"
            label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: "all", label: "All Statuses" },
              { value: "live", label: "Live" },
              { value: "in review", label: "In review" },
              { value: "draft", label: "Draft" },
            ]}
          />
        </div>
        <div className="w-full md:w-36">
          <Select
            id="prop-type-filter"
            label="Type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            options={types.map((t) => ({ value: t, label: t === "all" ? "All Types" : t }))}
          />
        </div>
        <div className="w-full md:w-36">
          <Select
            id="prop-city-filter"
            label="City"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            options={cities.map((c) => ({ value: c, label: c === "all" ? "All Cities" : c }))}
          />
        </div>
        <div className="inline-flex rounded-[10px] border border-[var(--lodale-border)] bg-[var(--lodale-bg)] p-0.5">
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            aria-label="Grid view"
            className={`p-2 rounded-[8px] cursor-pointer ${viewMode === "grid" ? "bg-[var(--lodale-surface)] text-[var(--lodale-ink)] shadow-xs" : "text-[var(--lodale-ink-muted)]"}`}
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            aria-label="List view"
            className={`p-2 rounded-[8px] cursor-pointer ${viewMode === "list" ? "bg-[var(--lodale-surface)] text-[var(--lodale-ink)] shadow-xs" : "text-[var(--lodale-ink-muted)]"}`}
          >
            <List className="h-4 w-4" />
          </button>
        </div>
      </FilterBar>

      {err && (
        <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--lodale-danger)]">{err}</p>
            <Button size="sm" variant="secondary" onClick={loadProperties}>Retry</Button>
          </div>
        </Card>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <SkeletonCard /><SkeletonCard /><SkeletonCard />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No properties found"
          text="Add your first rental property or adjust your search filters."
          action={<Button onClick={() => navigate("/dashboard/landlord/add-property")}>Add Property</Button>}
        />
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((prop) => {
            const chip = statusMeta(prop.status);
            const rentNum = Number(prop.rent_amount || 0);
            const periodLabel = prop.rent_period === "monthly" ? "/mo" : "/yr";
            return (
              <Card key={prop.id} padding="p-0" className="overflow-hidden flex flex-col">
                <div className="h-44 bg-[var(--lodale-surface-muted)]">
                  {prop.cover_image ? (
                    <img src={prop.cover_image} alt={prop.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center text-[var(--lodale-ink-muted)]">
                      <Home className="h-8 w-8" />
                    </div>
                  )}
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-[var(--lodale-ink)] truncate">{prop.title}</h3>
                      <StatusChip status={chip.status} label={chip.label} />
                    </div>
                    <p className="text-xs text-[var(--lodale-ink-muted)] truncate">
                      {[prop.address_line1, prop.city, prop.state].filter(Boolean).join(", ")}
                    </p>
                    <p className="text-xs font-medium text-[var(--lodale-ink-muted)] tabular-nums">
                      {occupancyText(prop)}
                    </p>
                    <div className="flex items-center gap-1.5 text-xs text-[var(--lodale-ink-muted)]">
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Manager: Unassigned</span>
                      <PreviewTag />
                    </div>
                  </div>
                  <div className="pt-3 border-t border-[var(--lodale-border)] flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[var(--lodale-ink)] tabular-nums">
                      {rentNum > 0 ? `${formatNaira(rentNum)}${periodLabel}` : "Rent not set"}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="ghost" onClick={() => navigate(`/dashboard/landlord/properties/${prop.id}`)} aria-label="View property">
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => navigate(`/dashboard/${managerMode ? "manager" : "landlord"}/properties/${prop.id}/edit`)} aria-label="Edit property">
                        <Edit className="h-4 w-4" />
                      </Button>
                      {!managerMode && (
                        <Button size="sm" variant="ghost" onClick={() => setArchiveTarget(prop)} aria-label="Archive property">
                          <Trash2 className="h-4 w-4 text-[var(--lodale-danger)]" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Table
          data={filtered}
          onRowClick={(p) => navigate(`/dashboard/landlord/properties/${p.id}`)}
          columns={[
            { key: "title", label: "Property", sortable: true },
            { key: "city", label: "City", sortable: true },
            { key: "occupancy", label: "Occupancy", render: (p) => occupancyText(p) },
            { key: "rent_amount", label: "Rent", numeric: true, sortable: true, render: (p) => (Number(p.rent_amount) > 0 ? formatNaira(p.rent_amount) : "Rent not set") },
            { key: "status", label: "Status", render: (p) => <StatusChip status={statusMeta(p.status).status} label={statusMeta(p.status).label} /> },
          ]}
          rowActions={(p) => (
            <div className="inline-flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => navigate(`/dashboard/${managerMode ? "manager" : "landlord"}/properties/${p.id}/edit`)}>Edit</Button>
              {!managerMode && (
                <Button size="sm" variant="danger" onClick={() => setArchiveTarget(p)}>Archive</Button>
              )}
            </div>
          )}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleArchive}
        title="Archive Property"
        message={`Archive "${archiveTarget?.title}"?`}
        confirmLabel="Archive"
        loading={archiving}
      />
    </div>
  );
}
