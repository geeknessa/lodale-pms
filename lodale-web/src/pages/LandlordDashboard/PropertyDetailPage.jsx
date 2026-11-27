import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Building2, Edit, FolderOpen, Trash2, UserCheck } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  errorMessage,
  formatDate,
  formatNaira,
  formatPropertyType,
  PageHeader,
  PreviewTag,
  SkeletonCard,
  StatusChip,
  Table,
  Tabs,
} from "../../components/ui";
import { propertyService } from "../../services/propertyService";
import { leaseService } from "../../services/leaseService";
import { rentService } from "../../services/rentService";
import { maintenanceService } from "../../services/maintenanceService";
import { triggerToast } from "../../context/ToastContext";

function statusMeta(status = "") {
  const s = String(status).toLowerCase();
  if (s === "approved" || s === "active" || s === "live") return { status: "verified", label: "Live" };
  if (s === "pending" || s === "pending_review" || s === "in_review") return { status: "pending", label: "In review" };
  return { status: "neutral", label: status || "Draft" };
}

export default function PropertyDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [tab, setTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [property, setProperty] = useState(null);
  const [leases, setLeases] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [repairs, setRepairs] = useState([]);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [propRes, leasesRes, invRes, repRes] = await Promise.all([
        propertyService.getPropertyById(id),
        leaseService.getMyLeases().catch(() => []),
        rentService.getMyInvoices().catch(() => []),
        maintenanceService.getMyRequests().catch(() => []),
      ]);
      const p = propRes?.property || propRes;
      setProperty(p);
      setLeases((Array.isArray(leasesRes) ? leasesRes : leasesRes?.leases || []).filter((l) => String(l.property_id) === String(id)));
      setInvoices((Array.isArray(invRes) ? invRes : invRes?.invoices || []).filter((i) => String(i.property_id) === String(id)));
      setRepairs((Array.isArray(repRes) ? repRes : repRes?.requests || []).filter((r) => String(r.property_id) === String(id)));
    } catch (e) {
      setErr(errorMessage(e, "Failed to load property details."));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleArchive = async () => {
    setArchiving(true);
    try {
      await propertyService.deleteProperty(id);
      triggerToast("Property archived.", "success");
      navigate("/dashboard/landlord/properties");
    } catch (e) {
      triggerToast(errorMessage(e, "Could not archive property."), "error");
    } finally {
      setArchiving(false);
      setArchiveOpen(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (err || !property) {
    return (
      <EmptyState
        icon={Building2}
        title="Property unavailable"
        text={err || "This property could not be loaded."}
        action={<Button onClick={() => navigate("/dashboard/landlord/properties")}>Back to Properties</Button>}
      />
    );
  }

  const chip = statusMeta(property.status);
  const units = Array.isArray(property.units) ? property.units : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={property.title}
        description={[property.address_line1, property.city, property.state].filter(Boolean).join(", ")}
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => navigate("/dashboard/landlord/properties")}>
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate(`/dashboard/landlord/properties/${id}/edit`)}>
              <Edit className="h-4 w-4" />
              <span>Edit</span>
            </Button>
            <Button variant="danger" size="sm" onClick={() => setArchiveOpen(true)}>
              <Trash2 className="h-4 w-4" />
              <span>Archive</span>
            </Button>
          </>
        }
      />

      <Tabs
        activeId={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "units", label: "Units", count: units.length },
          { id: "tenants", label: "Tenants", count: leases.length },
          { id: "finances", label: "Finances", count: invoices.length },
          { id: "maintenance", label: "Maintenance", count: repairs.length },
          { id: "documents", label: "Documents" },
          { id: "listing", label: "Listing" },
          { id: "manager", label: "Manager" },
        ]}
      />

      {tab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Property Summary</CardTitle>
              <StatusChip status={chip.status} label={chip.label} />
            </CardHeader>
            <CardContent className="space-y-4">
              {property.cover_image && (
                <img src={property.cover_image} alt={property.title} className="w-full h-56 object-cover rounded-[16px]" />
              )}
              <p className="text-sm text-[var(--lodale-ink-muted)]">{property.description || "No description provided."}</p>
              {Array.isArray(property.amenities) && property.amenities.length > 0 && (
                <div className="pt-2 space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--lodale-ink-muted)]">Amenities</p>
                  <div className="flex flex-wrap gap-1.5">
                    {property.amenities.map((a) => (
                      <Badge key={a} variant="info">{a}</Badge>
                    ))}
                  </div>
                </div>
              )}
              {Array.isArray(property.house_rules) && property.house_rules.length > 0 && (
                <div className="pt-2 space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--lodale-ink-muted)]">House Rules</p>
                  <div className="flex flex-wrap gap-1.5">
                    {property.house_rules.map((r) => (
                      <Badge key={r} variant="neutral">{r}</Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Key Specs</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between"><span className="text-[var(--lodale-ink-muted)]">Type</span><span className="font-medium">{formatPropertyType(property.property_type, "Residential")}</span></div>
              {units.length > 1 && (
                <div className="flex justify-between">
                  <span className="text-[var(--lodale-ink-muted)]">Total Units</span>
                  <span className="font-medium tabular-nums">{units.length} ({property.vacant_units_count ?? units.length} vacant)</span>
                </div>
              )}
              <div className="flex justify-between"><span className="text-[var(--lodale-ink-muted)]">Bedrooms</span><span className="font-medium tabular-nums">{property.bedrooms ?? 1}</span></div>
              <div className="flex justify-between"><span className="text-[var(--lodale-ink-muted)]">Bathrooms</span><span className="font-medium tabular-nums">{property.bathrooms ?? 1}</span></div>
              <div className="flex justify-between"><span className="text-[var(--lodale-ink-muted)]">Rent</span><span className="font-bold tabular-nums">{Number(property.rent_amount) > 0 ? `${formatNaira(property.rent_amount)}/yr${units.length > 1 ? " per unit" : ""}` : "Rent not set"}</span></div>
              <div className="flex justify-between"><span className="text-[var(--lodale-ink-muted)]">Minimum income</span><span className="font-medium">{property.minimum_income_required || "No Minimum Income"}</span></div>
              <div className="flex justify-between"><span className="text-[var(--lodale-ink-muted)]">Guarantor</span><span className="font-medium">{property.requires_guarantor ? "Required" : "Not required"}</span></div>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "units" && (
        <Table
          data={units}
          emptyTitle="No units configured"
          emptyText="Single-unit properties or unconfigured blocks appear here."
          columns={[
            { key: "unit_name", label: "Unit" },
            { key: "bedrooms", label: "Beds", numeric: true },
            { key: "bathrooms", label: "Baths", numeric: true },
            { key: "rent_amount", label: "Rent", numeric: true, render: (u) => (Number(u.rent_amount) > 0 ? formatNaira(u.rent_amount) : "Rent not set") },
            { key: "status", label: "Status", render: (u) => <StatusChip status={u.status === "occupied" ? "paid" : "neutral"} label={u.status || "vacant"} /> },
          ]}
        />
      )}

      {tab === "tenants" && (
        <Table
          data={leases}
          emptyTitle="No active tenants"
          emptyText="Tenants with signed leases on this property will appear here."
          columns={[
            { key: "tenant_name", label: "Tenant", render: (l) => l.tenant_name || l.tenant_email || "Tenant" },
            { key: "start_date", label: "Start", render: (l) => formatDate(l.start_date) },
            { key: "end_date", label: "End", render: (l) => formatDate(l.end_date) },
            { key: "status", label: "Status", render: (l) => <StatusChip status={l.status === "active" ? "paid" : "pending"} label={l.status} /> },
          ]}
        />
      )}

      {tab === "finances" && (
        <Table
          data={invoices}
          emptyTitle="No invoices yet"
          emptyText="Rent invoices for this property will appear here."
          columns={[
            { key: "invoice_number", label: "Invoice", render: (i) => i.invoice_number || i.id?.slice(0, 8) },
            { key: "grand_total", label: "Amount", numeric: true, render: (i) => formatNaira(i.grand_total ?? i.amount) },
            { key: "due_date", label: "Due", render: (i) => formatDate(i.due_date) },
            { key: "status", label: "Status", render: (i) => <StatusChip status={i.status === "paid" ? "paid" : i.status === "overdue" ? "overdue" : "due"} label={i.status} /> },
          ]}
        />
      )}

      {tab === "maintenance" && (
        <Table
          data={repairs}
          emptyTitle="No maintenance requests"
          emptyText="Repair requests submitted for this property will appear here."
          columns={[
            { key: "title", label: "Request" },
            { key: "priority", label: "Priority", render: (r) => <StatusChip status={r.priority === "urgent" ? "overdue" : "neutral"} label={r.priority || "normal"} /> },
            { key: "status", label: "Status", render: (r) => <StatusChip status={r.status === "resolved" ? "paid" : "pending"} label={r.status} /> },
            { key: "created_at", label: "Created", render: (r) => formatDate(r.created_at) },
          ]}
        />
      )}

      {tab === "documents" && (
        <EmptyState icon={FolderOpen} title="No documents uploaded" text="Ownership deeds and signed leases for this property will appear here." />
      )}

      {tab === "listing" && (
        <Card>
          <CardHeader>
            <CardTitle>Public Listing Status</CardTitle>
            <StatusChip status={chip.status} label={chip.label} />
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-4">
            <p className="text-sm text-[var(--lodale-ink-muted)]">
              Manage public visibility, photos, and pricing in the property editor.
            </p>
            <Button onClick={() => navigate(`/dashboard/landlord/properties/${id}/edit`)}>Edit Listing</Button>
          </CardContent>
        </Card>
      )}

      {tab === "manager" && (
        <EmptyState
          icon={UserCheck}
          title="No manager assigned"
          text="Assign a property manager to handle day-to-day operations for this property."
          action={<div className="flex items-center gap-2"><Button variant="secondary" onClick={() => navigate("/dashboard/landlord/managers")}>Manage Permissions</Button><PreviewTag /></div>}
        />
      )}

      <ConfirmDialog
        isOpen={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        onConfirm={handleArchive}
        title="Archive Property"
        message={`Are you sure you want to archive "${property.title}"?`}
        confirmLabel="Archive"
        loading={archiving}
      />
    </div>
  );
}

