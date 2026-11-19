import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { Logo } from "../components/Logo";
import { Button, Card, CardContent } from "../components/ui";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-[var(--lodale-bg)] text-[var(--lodale-ink)] flex flex-col items-center justify-center p-6 text-center">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <Logo />
        </div>
        <Card>
          <CardContent className="space-y-4 py-8">
            <div className="flex justify-center text-[var(--lodale-primary)]">
              <Compass className="h-12 w-12" aria-hidden="true" />
            </div>
            <h1 className="font-display text-2xl font-bold">Page not found</h1>
            <p className="text-sm text-[var(--lodale-ink-muted)]">
              The page you are looking for does not exist or may have moved.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              <Link to="/explore">
                <Button variant="primary">Explore Homes</Button>
              </Link>
              <Link to="/login">
                <Button variant="secondary">Sign In</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

