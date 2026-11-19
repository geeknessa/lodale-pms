import { Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button, EmptyState, PageHeader } from "../components/ui";

export default function ComingSoonPage({
  title = "Coming Soon",
  description = "This section is part of the Lodale v3 specification and is scheduled for the next build phase.",
  backTo = "/dashboard/landlord/home",
  backLabel = "Back to Dashboard",
}) {
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} />
      <EmptyState
        icon={Sparkles}
        title={`${title} is coming soon`}
        text={description}
        action={
          <Button variant="primary" onClick={() => navigate(backTo)}>
            {backLabel}
          </Button>
        }
      />
    </div>
  );
}

