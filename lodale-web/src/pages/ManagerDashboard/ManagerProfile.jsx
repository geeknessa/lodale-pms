import { Building2, Clock, ShieldCheck } from "lucide-react";
import { Badge, Card, CardContent, PageHeader, StatCard } from "../../components/ui";
import { useActingFor } from "../../context/ActingForContext";
import { useProfileSync } from "../../hooks/useProfileSync";

export default function ManagerProfile() {
  const { profile } = useProfileSync();
  const { selectedLandlord } = useActingFor();
  const name = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") || "Property Manager";
  const propCount = (selectedLandlord?.propertyIds || []).length;

  return (
    <div className="space-y-6">
      <PageHeader title="Manager Profile" description="Your identity and performance for the currently selected landlord." />

      <Card>
        <CardContent className="flex items-center gap-4">
          <div className="h-14 w-14 rounded-full bg-[var(--lodale-surface-muted)] text-[var(--lodale-primary)] flex items-center justify-center font-display text-lg font-bold">
            {name.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-xl font-bold text-[var(--lodale-ink)]">{name}</h2>
              <Badge variant="verified"><ShieldCheck className="h-3.5 w-3.5" /> Verified</Badge>
            </div>
            <p className="text-xs text-[var(--lodale-ink-muted)] mt-1">
              Managing {propCount} {propCount === 1 ? "property" : "properties"}
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-2">
        <p className="text-xs font-semibold text-[var(--lodale-ink-muted)]">
          Visible only to {selectedLandlord?.landlordName || "this landlord"} for their properties
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <StatCard icon={Clock} label="Response Time" value="2.4h" state="info" />
          <StatCard icon={Clock} label="Resolution Time" value="18h" state="neutral" />
          <StatCard icon={Building2} label="Collection Rate" value="94%" state="success" />
        </div>
      </div>
    </div>
  );
}

