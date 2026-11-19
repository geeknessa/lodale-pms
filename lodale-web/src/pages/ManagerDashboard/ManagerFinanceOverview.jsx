import { LockedAction, Permitted } from "../../components/Permitted";
import { Card, CardContent, PageHeader } from "../../components/ui";
import PerformanceOverview from "../LandlordDashboard/PerformanceOverview";

export default function ManagerFinanceOverview() {
  return (
    <Permitted
      perm="view_financials"
      fallback={
        <div className="space-y-6">
          <PageHeader
            title="Performance Overview"
            description="Viewing income totals and financial performance requires landlord permission."
          />
          <Card>
            <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-sm text-[var(--lodale-ink-muted)]">
                Ask the landlord to grant &quot;See income totals and Performance Overview&quot; to unlock this view.
              </p>
              <LockedAction perm="view_financials" target="Performance Overview" label="Request access" />
            </CardContent>
          </Card>
        </div>
      }
    >
      <PerformanceOverview managerMode />
    </Permitted>
  );
}

