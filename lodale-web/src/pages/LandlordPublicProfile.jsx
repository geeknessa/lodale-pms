import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ShieldCheck, Star } from "lucide-react";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, SkeletonCard, formatDate } from "../components/ui";
import { ratingService } from "../services/ratingService";

export default function LandlordPublicProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [score, setScore] = useState(null);
  const [reviews, setReviews] = useState([]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [sc, revs] = await Promise.all([
          ratingService.getUserScore(id).catch(() => null),
          ratingService.getCanonicalReviews(id).catch(() => []),
        ]);
        if (!active) return;
        setScore(sc);
        setReviews(Array.isArray(revs) ? revs : []);
      } finally {
        if (active) setLoading(false);
      }
    }
    if (id) load();
    return () => { active = false; };
  }, [id]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button size="sm" variant="secondary" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>
        <h1 className="font-display text-2xl font-bold text-[var(--lodale-ink)]">Landlord Profile</h1>
      </div>

      {loading ? (
        <SkeletonCard />
      ) : (
        <>
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <CardTitle>Verified Landlord</CardTitle>
                <Badge variant="verified">
                  <ShieldCheck className="h-3.5 w-3.5" /> Verified
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {score?.reviewCount > 0 ? (
                <div className="flex items-center gap-2">
                  <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
                  <span className="text-xl font-bold tabular-nums">{Number(score.stars || 0).toFixed(1)}</span>
                  <span className="text-xs text-[var(--lodale-ink-muted)]">
                    ({score.reviewCount} verified {score.reviewCount === 1 ? "review" : "reviews"})
                  </span>
                </div>
              ) : (
                <p className="text-sm text-[var(--lodale-ink-muted)]">
                  {score?.displayLabel || "New · ID Verified"} — {score?.summary || "No completed tenancies yet."}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Published Reviews</CardTitle>
            </CardHeader>
            <CardContent>
              {reviews.length === 0 ? (
                <EmptyState icon={Star} title="No reviews yet" text="Published tenant reviews appear here." />
              ) : (
                <div className="divide-y divide-[var(--lodale-border)]">
                  {reviews.map((rev, i) => (
                    <div key={rev.id || i} className="py-3 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold flex items-center gap-1">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          {Number(rev.rating || 5).toFixed(1)}
                        </span>
                        <span className="text-[var(--lodale-ink-muted)]">{formatDate(rev.created_at)}</span>
                      </div>
                      <p className="text-sm text-[var(--lodale-ink)]">{rev.comment || "No comment."}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

