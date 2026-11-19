import { useState } from "react";
import { Building2, CheckCircle2, Home, Moon, Sun, Users, Wallet } from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import {
  AreaChart,
  Badge,
  BarChart,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  ConfirmDialog,
  DonutChart,
  Drawer,
  EmptyState,
  errorMessage,
  FilterBar,
  formatDate,
  formatNaira,
  Input,
  Modal,
  PageHeader,
  ProgressBar,
  ProgressRing,
  Select,
  SkeletonCard,
  SkeletonTable,
  StatCard,
  StatusChip,
  Stepper,
  Switch,
  Table,
  Tabs,
  Timeline,
} from "../components/ui";

const SAMPLE_ROWS = [
  { id: "1", tenant: "Adaobi Okafor", unit: "Flat 2, Wuse II", rent: 2500000, status: "paid", due: "2026-11-01" },
  { id: "2", tenant: "Chidi Nwosu", unit: "Studio B, Lekki", rent: 1800000, status: "due", due: "2026-11-25" },
  { id: "3", tenant: "Ibrahim Musa", unit: "Duplex 4, Maitama", rent: 6500000, status: "overdue", due: "2026-10-15" },
];

const CHART_DATA = [
  { name: "Jul", value: 1800000 },
  { name: "Aug", value: 2400000 },
  { name: "Sep", value: 2100000 },
  { name: "Oct", value: 3200000 },
  { name: "Nov", value: 3900000 },
];

export default function DevUiGallery() {
  const { isDark, toggleTheme } = useTheme();
  const [modalOpen, setModalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const [switched, setSwitched] = useState(true);
  const [checked, setChecked] = useState(true);

  return (
    <div className="min-h-screen bg-[var(--lodale-bg)] text-[var(--lodale-ink)] p-6 md:p-10">
      <div className="mx-auto max-w-6xl space-y-8">
        <PageHeader
          title="Lodale UI Kit Gallery"
          description="Development-only showcase of all design-system primitives in light and dark mode."
          actions={
            <Button variant="secondary" onClick={toggleTheme}>
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              <span>{isDark ? "Light Mode" : "Dark Mode"}</span>
            </Button>
          }
        />

        {/* Buttons & Chips */}
        <Card>
          <CardHeader><CardTitle>Buttons, Badges & Status Chips</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button variant="primary">Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Danger</Button>
              <Button variant="primary" loading>Loading</Button>
              <Button size="sm">Small</Button>
              <Button size="lg">Large</Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <StatusChip status="paid" />
              <StatusChip status="due" />
              <StatusChip status="overdue" />
              <StatusChip status="pending" />
              <StatusChip status="verified" />
              <StatusChip status="info" />
              <StatusChip status="neutral" />
              <Badge variant="info">New</Badge>
            </div>
          </CardContent>
        </Card>

        {/* StatCards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={Wallet} label="Rent Collected" value={formatNaira(10800000)} change="+12.4%" state="success" />
          <StatCard icon={Building2} label="Occupancy" value="92%" change="+3%" state="info" />
          <StatCard icon={Users} label="Pending Applications" value="6" state="warning" />
          <StatCard icon={Home} label="Overdue Rent" value={formatNaira(6500000)} change="-4%" changeDirection="down" state="danger" />
        </div>

        {/* Table + FilterBar + Tabs */}
        <Card>
          <CardHeader>
            <CardTitle>Table, FilterBar & Tabs</CardTitle>
            <Tabs
              activeId={tab}
              onChange={setTab}
              tabs={[
                { id: "all", label: "All", count: 3 },
                { id: "paid", label: "Paid", count: 1 },
                { id: "overdue", label: "Overdue", count: 1 },
              ]}
            />
          </CardHeader>
          <CardContent className="space-y-4">
            <FilterBar search={search} onSearchChange={setSearch} searchPlaceholder="Filter tenants...">
              <Button variant="secondary" size="sm" onClick={() => setModalOpen(true)}>Open Modal</Button>
              <Button variant="secondary" size="sm" onClick={() => setDrawerOpen(true)}>Open Drawer</Button>
              <Button variant="danger" size="sm" onClick={() => setConfirmOpen(true)}>Confirm Delete</Button>
            </FilterBar>
            <Table
              data={SAMPLE_ROWS.filter((r) => (tab === "all" ? true : r.status === tab))}
              columns={[
                { key: "tenant", label: "Tenant", sortable: true },
                { key: "unit", label: "Unit" },
                { key: "rent", label: "Rent", sortable: true, numeric: true, render: (r) => formatNaira(r.rent) },
                { key: "due", label: "Due Date", render: (r) => formatDate(r.due) },
                { key: "status", label: "Status", render: (r) => <StatusChip status={r.status} /> },
              ]}
              rowActions={() => <Button size="sm" variant="ghost" onClick={() => setDrawerOpen(true)}>View</Button>}
            />
          </CardContent>
        </Card>

        {/* Forms, Progress, Stepper, Timeline */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader><CardTitle>Form Controls & Stepper</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <Stepper steps={["Identity", "Property", "Publish"]} currentStep={1} />
              <Input id="dev-title" label="Property Title" placeholder="e.g. Oakridge Apartments" />
              <Select
                id="dev-period"
                label="Rent Period"
                options={[
                  { value: "annually", label: "Annually" },
                  { value: "biannually", label: "Bi-Annually" },
                ]}
              />
              <div className="flex flex-wrap items-center gap-6">
                <Switch id="dev-switch" checked={switched} onChange={setSwitched} label="Auto-reminders" />
                <Checkbox id="dev-check" checked={checked} onChange={setChecked} label="Require guarantor" />
              </div>
              <p className="text-xs text-[var(--lodale-ink-muted)]">
                Friendly error demo: {errorMessage(new Error("relation \"rent_invoices\" does not exist"))}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Progress & Timeline</CardTitle></CardHeader>
            <CardContent className="space-y-5">
              <ProgressBar value={82} label="Portfolio Occupancy" tone="success" />
              <div className="flex items-center gap-6">
                <ProgressRing value={92} label="Collection" />
                <Timeline
                  items={[
                    { title: "Lease signed by tenant", time: "Today, 10:14 AM", tone: "success" },
                    { title: "Invoice INV-014 issued", time: "Yesterday", tone: "info" },
                    { title: "Inspection requested", time: "14 Nov", tone: "warning" },
                  ]}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card><CardHeader><CardTitle>Area Chart</CardTitle></CardHeader><CardContent><AreaChart data={CHART_DATA} /></CardContent></Card>
          <Card><CardHeader><CardTitle>Bar Chart</CardTitle></CardHeader><CardContent><BarChart data={CHART_DATA} /></CardContent></Card>
          <Card>
            <CardHeader><CardTitle>Donut Chart</CardTitle></CardHeader>
            <CardContent>
              <DonutChart
                data={[
                  { name: "Paid", value: 12 },
                  { name: "Due", value: 3 },
                  { name: "Overdue", value: 1 },
                ]}
              />
            </CardContent>
          </Card>
        </div>

        {/* Skeletons & EmptyState */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-4">
            <SkeletonCard />
            <SkeletonTable rows={3} />
          </div>
          <EmptyState
            icon={CheckCircle2}
            title="No pending verifications"
            text="All submitted landlord and tenant records have been reviewed."
            action={<Button variant="primary">Refresh Queue</Button>}
          />
        </div>

        <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Sample Modal" description="Supports Esc to close and focus trapping.">
          <p className="text-sm text-[var(--lodale-ink-muted)]">Modal body content using semantic tokens.</p>
        </Modal>

        <Drawer isOpen={drawerOpen} onClose={() => setDrawerOpen(false)} title="Tenant Details" description="Right slide-over drawer">
          <p className="text-sm text-[var(--lodale-ink-muted)]">Drawer detail content.</p>
        </Drawer>

        <ConfirmDialog
          isOpen={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          onConfirm={() => setConfirmOpen(false)}
          title="Delete Listing"
          message="This action cannot be undone."
          confirmLabel="Delete Permanently"
          requireText="DELETE"
        />
      </div>
    </div>
  );
}

