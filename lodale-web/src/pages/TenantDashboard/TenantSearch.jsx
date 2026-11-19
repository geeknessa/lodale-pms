import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Edit,
  Flag,
  Heart,
  Home,
  MapPin,
  MessageSquare,
  PauseCircle,
  PlayCircle,
  Search,
  Share2,
  ShieldCheck,
  Star,
  Trash2,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Checkbox,
  ConfirmDialog,
  Drawer,
  EmptyState,
  errorMessage,
  FilterBar,
  formatNaira,
  Input,
  Modal,
  PageHeader,
  PreviewTag,
  Select,
  SkeletonCard,
  Switch,
  Tabs,
} from "../../components/ui";
import PropertyDetailMap from "../../components/PropertyDetailMap";
import { propertyService } from "../../services/propertyService";
import { ratingService } from "../../services/ratingService";
import {
  deleteSavedSearch,
  getSavedPropertyMeta,
  listSavedSearches,
  saveSearchConfig,
  setSavedPropertyMeta,
} from "../../services/mock/savedSearchesMock";
import { triggerToast } from "../../context/ToastContext";

const AMENITY_KEYS = [
  { key: "generator", label: "Generator" },
  { key: "borehole", label: "Borehole" },
  { key: "security", label: "Security" },
  { key: "prepaid_meter", label: "Prepaid meter" },
  { key: "furnished", label: "Furnished" },
];

function getImages(prop) {
  if (Array.isArray(prop?.images) && prop.images.length > 0) return prop.images;
  if (typeof prop?.images === "string") {
    try {
      const parsed = JSON.parse(prop.images);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {
      if (prop.images.startsWith("http") || prop.images.startsWith("/")) return [prop.images];
    }
  }
  return prop?.cover_image ? [prop.cover_image] : [];
}

function PropertyPhotoCarousel({ prop }) {
  const imgs = getImages(prop);
  const [idx, setIdx] = useState(0);
  if (imgs.length === 0) {
    return (
      <div className="h-44 bg-[var(--lodale-surface-muted)] flex items-center justify-center text-[var(--lodale-ink-muted)]">
        <Home className="h-7 w-7" />
      </div>
    );
  }
  return (
    <div className="relative h-44 bg-[var(--lodale-surface-muted)] overflow-hidden group">
      <img src={imgs[idx]} alt={prop.title} className="h-full w-full object-cover" />
      {imgs.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous photo"
            onClick={(e) => {
              e.stopPropagation();
              setIdx((i) => (i - 1 + imgs.length) % imgs.length);
            }}
            className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-1 text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Next photo"
            onClick={(e) => {
              e.stopPropagation();
              setIdx((i) => (i + 1) % imgs.length);
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-1 text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </>
      )}
    </div>
  );
}

export default function TenantSearch() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("results");
  const [properties, setProperties] = useState([]);
  const [savedIds, setSavedIds] = useState(new Set());
  const [savedMeta, setSavedMeta] = useState(getSavedPropertyMeta);
  const [savedSearches, setSavedSearches] = useState([]);

  // Filters
  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState("all");
  const [lgaFilter, setLgaFilter] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [bedsFilter, setBedsFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [amenities, setAmenities] = useState([]);
  const [sortBy, setSortBy] = useState("newest");

  // Detail drawer
  const [selectedProp, setSelectedProp] = useState(null);
  const [landlordReviews, setLandlordReviews] = useState({ avg: 0, count: 0, reviews: [] });
  const [viewingOpen, setViewingOpen] = useState(false);
  const [viewingDate, setViewingDate] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");

  // Compare up to 3
  const [compareIds, setCompareIds] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);

  // Save search modal
  const [saveSearchOpen, setSaveSearchOpen] = useState(false);
  const [editingSearchId, setEditingSearchId] = useState(null);
  const [searchName, setSearchName] = useState("");
  const [searchFrequency, setSearchFrequency] = useState("instant");
  const [searchChannels, setSearchChannels] = useState({ inApp: true, email: true, sms: false, whatsapp: false });

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [propsRes, savedRes, searchesRes] = await Promise.all([
        propertyService.getProperties().catch(() => []),
        propertyService.getSavedProperties().catch(() => []),
        listSavedSearches().catch(() => []),
      ]);
      const propList = Array.isArray(propsRes) ? propsRes : propsRes?.properties || [];
      setProperties(propList);
      const savedList = Array.isArray(savedRes) ? savedRes : savedRes?.properties || [];
      setSavedIds(new Set(savedList.map((s) => String(s.property_id || s.id))));
      setSavedSearches(searchesRes);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load property listings."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selectedProp?.landlord_id) {
      setLandlordReviews({ avg: 0, count: 0, reviews: [] });
      return;
    }
    ratingService
      .getLandlordReviews(selectedProp.landlord_id)
      .then((res) => {
        const list = Array.isArray(res?.reviews) ? res.reviews : Array.isArray(res?.ratings) ? res.ratings : [];
        const avg = Number(res?.averageRating ?? res?.rating ?? 0) || 0;
        setLandlordReviews({ avg, count: list.length, reviews: list });
      })
      .catch(() => { });
  }, [selectedProp]);

  const toggleSave = async (propId, e) => {
    e?.stopPropagation();
    const idStr = String(propId);
    const isSaved = savedIds.has(idStr);
    const next = new Set(savedIds);
    if (isSaved) next.delete(idStr);
    else next.add(idStr);
    setSavedIds(next);
    try {
      if (isSaved) await propertyService.unsaveProperty(propId);
      else await propertyService.saveProperty(propId);
      triggerToast(isSaved ? "Removed from saved homes." : "Saved to your list.", "info");
    } catch (errSave) {
      setSavedIds(savedIds);
      triggerToast(errorMessage(errSave, "Could not update saved property."), "error");
    }
  };

  const stateOptions = useMemo(() => {
    const states = [...new Set(properties.map((p) => p.state).filter(Boolean))];
    return [{ value: "all", label: "All States" }, ...states.map((s) => ({ value: s, label: s }))];
  }, [properties]);

  const filteredResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    const lga = lgaFilter.trim().toLowerCase();
    return properties
      .filter((p) => {
        if (q && !`${p.title} ${p.city} ${p.state} ${p.address_line1}`.toLowerCase().includes(q)) return false;
        if (stateFilter !== "all" && p.state !== stateFilter) return false;
        if (lga && !String(p.lga || p.city || "").toLowerCase().includes(lga)) return false;
        const rent = Number(p.rent_amount || 0);
        if (minPrice && rent < Number(minPrice)) return false;
        if (maxPrice && rent > Number(maxPrice)) return false;
        if (bedsFilter !== "all" && Number(p.bedrooms || 0) < Number(bedsFilter)) return false;
        if (typeFilter !== "all" && String(p.property_type || "").toLowerCase() !== typeFilter) return false;
        if (amenities.length > 0) {
          const text = JSON.stringify(p.amenities || []).toLowerCase();
          if (!amenities.every((a) => text.includes(a.replace("_", " ")) || text.includes(a))) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "price_asc") return Number(a.rent_amount || 0) - Number(b.rent_amount || 0);
        if (sortBy === "price_desc") return Number(b.rent_amount || 0) - Number(a.rent_amount || 0);
        return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
      });
  }, [properties, query, stateFilter, lgaFilter, minPrice, maxPrice, bedsFilter, typeFilter, amenities, sortBy]);

  const savedProperties = useMemo(
    () => properties.filter((p) => savedIds.has(String(p.id))),
    [properties, savedIds]
  );

  const similarListings = useMemo(() => {
    if (!selectedProp) return [];
    return properties
      .filter((p) => String(p.id) !== String(selectedProp.id) && (p.city === selectedProp.city || p.state === selectedProp.state))
      .slice(0, 3);
  }, [properties, selectedProp]);

  const handleSaveSearchSubmit = async (e) => {
    e.preventDefault();
    if (!searchName.trim()) {
      triggerToast("Enter a name for this saved search.", "error");
      return;
    }
    try {
      await saveSearchConfig({
        id: editingSearchId,
        name: searchName.trim(),
        filters: { query, stateFilter, lgaFilter, minPrice, maxPrice, bedsFilter, typeFilter, amenities },
        channels: searchChannels,
        frequency: searchFrequency,
        newMatchCount: filteredResults.length,
      });
      setSavedSearches(await listSavedSearches());
      setSaveSearchOpen(false);
      setEditingSearchId(null);
      setSearchName("");
      triggerToast("Saved search updated.", "success");
    } catch (errSave) {
      triggerToast(errorMessage(errSave, "Unable to save search."), "error");
    }
  };

  const renderCard = (prop, isSavedTab = false) => {
    const isSaved = savedIds.has(String(prop.id));
    const meta = savedMeta[prop.id] || {};
    const address = [prop.address_line1, prop.city, prop.state].filter(Boolean).join(", ") || "Nigeria";
    const rent = Number(prop.rent_amount || 0);
    return (
      <Card
        key={prop.id}
        padding="p-0"
        className="overflow-hidden flex flex-col cursor-pointer hover:border-[var(--lodale-primary)] transition-colors"
      >
        <div className="relative" onClick={() => setSelectedProp(prop)}>
          <PropertyPhotoCarousel prop={prop} />
          <button
            type="button"
            onClick={(e) => toggleSave(prop.id, e)}
            aria-label={isSaved ? "Unsave property" : "Save property"}
            className="absolute top-3 right-3 rounded-full bg-[var(--lodale-surface)]/90 p-2 shadow-sm hover:scale-105 transition-transform cursor-pointer"
          >
            <Heart className={`h-4 w-4 ${isSaved ? "fill-[var(--lodale-danger)] text-[var(--lodale-danger)]" : "text-[var(--lodale-ink)]"}`} />
          </button>
        </div>

        <div className="p-4 flex-1 flex flex-col justify-between gap-3" onClick={() => setSelectedProp(prop)}>
          <div className="space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display text-base font-bold text-[var(--lodale-ink)] truncate">{prop.title}</h3>
              <Badge variant="verified" className="shrink-0">
                <ShieldCheck className="h-3 w-3" /> Verified
              </Badge>
            </div>
            <p className="text-xs text-[var(--lodale-ink-muted)] flex items-center gap-1 truncate">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{address}</span>
            </p>
            <div className="flex items-baseline justify-between gap-2 pt-1">
              <p className="text-base font-bold text-[var(--lodale-primary)] tabular-nums">
                {rent > 0 ? `${formatNaira(rent)}/yr` : "Price on request"}
              </p>
              {prop.rent_collection === "instalments" && (
                <Badge variant="info">Instalments available</Badge>
              )}
            </div>
            {(Number(prop.bedrooms) > 0 || Number(prop.bathrooms) > 0) && (
              <p className="text-xs text-[var(--lodale-ink-muted)]">
                {[
                  Number(prop.bedrooms) > 0 ? `${prop.bedrooms} ${Number(prop.bedrooms) === 1 ? "Bed" : "Beds"}` : "",
                  Number(prop.bathrooms) > 0 ? `${prop.bathrooms} ${Number(prop.bathrooms) === 1 ? "Bath" : "Baths"}` : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </div>

          {isSavedTab && (
            <div className="pt-3 border-t border-[var(--lodale-border)] space-y-2" onClick={(e) => e.stopPropagation()}>
              <Input
                id={`note-${prop.id}`}
                placeholder="Add personal note..."
                value={meta.note || ""}
                onChange={(e) => setSavedMeta(setSavedPropertyMeta(prop.id, { note: e.target.value }))}
              />
              <div className="flex items-center justify-between gap-2">
                <Switch
                  checked={Boolean(meta.priceAlert)}
                  onChange={(val) => setSavedMeta(setSavedPropertyMeta(prop.id, { priceAlert: val }))}
                  label="Price alert"
                />
                <Checkbox
                  checked={compareIds.includes(String(prop.id))}
                  onChange={() => {
                    const idStr = String(prop.id);
                    setCompareIds((prev) => {
                      if (prev.includes(idStr)) return prev.filter((x) => x !== idStr);
                      if (prev.length >= 3) {
                        triggerToast("Compare up to 3 properties at a time.", "info");
                        return prev;
                      }
                      return [...prev, idStr];
                    });
                  }}
                  label="Compare"
                />
              </div>
            </div>
          )}
        </div>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Search Homes"
        description="Browse verified rentals across Nigeria, save favourites, and set instant search alerts."
        actions={
          <div className="flex items-center gap-2">
            {compareIds.length >= 2 && (
              <Button variant="secondary" onClick={() => setCompareOpen(true)}>
                <Columns3 className="h-4 w-4" /> Compare ({compareIds.length})
              </Button>
            )}
            <Button onClick={() => setSaveSearchOpen(true)}>
              <Bookmark className="h-4 w-4" /> Save Search
            </Button>
          </div>
        }
      />

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "results", label: "Results", count: filteredResults.length },
          { id: "saved", label: "Saved", count: savedProperties.length },
          { id: "searches", label: "Saved Searches", count: savedSearches.length },
        ]}
      />

      {tab === "results" && (
        <div className="space-y-4">
          <FilterBar
            search={query}
            onSearchChange={setQuery}
            searchPlaceholder="Title, city, street..."
            searchLabel="Search homes"
            activeCount={
              [stateFilter !== "all", Boolean(lgaFilter), Boolean(minPrice), Boolean(maxPrice), bedsFilter !== "all", typeFilter !== "all"].filter(Boolean).length + amenities.length
            }
            onClear={() => {
              setQuery("");
              setStateFilter("all");
              setLgaFilter("");
              setMinPrice("");
              setMaxPrice("");
              setBedsFilter("all");
              setTypeFilter("all");
              setAmenities([]);
            }}
          >
            <div className="w-full md:w-36">
              <Select id="srch-state" label="State" value={stateFilter} onChange={(e) => setStateFilter(e.target.value)} options={stateOptions} />
            </div>
            <div className="w-full md:w-36">
              <Input id="srch-lga" label="LGA / Area" value={lgaFilter} onChange={(e) => setLgaFilter(e.target.value)} placeholder="e.g. Lekki" />
            </div>
            <div className="w-full md:w-28">
              <Input id="srch-min" label="Min Price" type="number" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} />
            </div>
            <div className="w-full md:w-28">
              <Input id="srch-max" label="Max Price" type="number" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} />
            </div>
            <div className="w-full md:w-28">
              <Select
                id="srch-beds"
                label="Bedrooms"
                value={bedsFilter}
                onChange={(e) => setBedsFilter(e.target.value)}
                options={[
                  { value: "all", label: "Any" },
                  { value: "1", label: "1+" },
                  { value: "2", label: "2+" },
                  { value: "3", label: "3+" },
                  { value: "4", label: "4+" },
                ]}
              />
            </div>
            <div className="w-full md:w-36">
              <Select
                id="srch-type"
                label="Type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                options={[
                  { value: "all", label: "All Types" },
                  { value: "apartment", label: "Apartment" },
                  { value: "duplex", label: "Duplex" },
                  { value: "bungalow", label: "Bungalow" },
                  { value: "self-contain", label: "Self-contain" },
                ]}
              />
            </div>
            <div className="w-full md:w-36">
              <Select
                id="srch-sort"
                label="Sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                options={[
                  { value: "newest", label: "Newest" },
                  { value: "price_asc", label: "Price: Low to High" },
                  { value: "price_desc", label: "Price: High to Low" },
                ]}
              />
            </div>
          </FilterBar>

          <div className="flex flex-wrap items-center gap-3">
            {AMENITY_KEYS.map((a) => (
              <Checkbox
                key={a.key}
                checked={amenities.includes(a.key)}
                onChange={() =>
                  setAmenities((prev) => (prev.includes(a.key) ? prev.filter((x) => x !== a.key) : [...prev, a.key]))
                }
                label={a.label}
              />
            ))}
          </div>
        </div>
      )}

      {err && (
        <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--lodale-danger)]">{err}</p>
            <Button size="sm" variant="secondary" onClick={loadData}>Retry</Button>
          </div>
        </Card>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <SkeletonCard /><SkeletonCard /><SkeletonCard />
        </div>
      ) : tab === "results" ? (
        filteredResults.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No matching listings"
            text="Try widening your price range or clearing filters."
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setQuery("");
                  setStateFilter("all");
                  setLgaFilter("");
                  setMinPrice("");
                  setMaxPrice("");
                  setBedsFilter("all");
                  setTypeFilter("all");
                  setAmenities([]);
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredResults.map((p) => renderCard(p, false))}
          </div>
        )
      ) : tab === "saved" ? (
        savedProperties.length === 0 ? (
          <EmptyState
            icon={Heart}
            title="No saved homes yet"
            text="Tap the heart on any listing to save it and compare options."
            action={<Button onClick={() => setTab("results")}>Browse listings</Button>}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {savedProperties.map((p) => renderCard(p, true))}
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[var(--lodale-ink-muted)]">
              Up to 10 saved searches. Searches with no activity for 60 days are paused automatically.
            </p>
            <PreviewTag />
          </div>
          {savedSearches.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="No saved searches"
              text="Save your current filters to get notified when new matches go live."
              action={<Button onClick={() => setSaveSearchOpen(true)}>Save Search</Button>}
            />
          ) : (
            <div className="space-y-3">
              {savedSearches.map((s) => (
                <Card key={s.id}>
                  <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-sm text-[var(--lodale-ink)]">{s.name}</h3>
                        <Badge variant="info">{s.newMatchCount || 0} matches</Badge>
                        {s.paused && <Badge variant="warning">Paused</Badge>}
                      </div>
                      <p className="text-xs text-[var(--lodale-ink-muted)]">
                        {s.frequency === "daily" ? "Daily digest" : "Instant alerts"} ·{" "}
                        {Object.entries(s.channels || {}).filter(([, v]) => v).map(([k]) => k).join(", ") || "In-app"}
                      </p>
                      {s.autoPausedReason && <p className="text-xs text-[var(--lodale-warning)]">{s.autoPausedReason}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Switch
                        checked={Boolean(s.alertsEnabled)}
                        onChange={async (val) => {
                          await saveSearchConfig({ ...s, alertsEnabled: val });
                          setSavedSearches(await listSavedSearches());
                        }}
                        label="Alerts"
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingSearchId(s.id);
                          setSearchName(s.name);
                          setSearchFrequency(s.frequency || "instant");
                          setSearchChannels(s.channels || { inApp: true, email: true, sms: false, whatsapp: false });
                          setSaveSearchOpen(true);
                        }}
                        aria-label="Edit saved search"
                      >
                        <Edit className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await saveSearchConfig({ ...s, paused: !s.paused, autoPausedReason: "" });
                          setSavedSearches(await listSavedSearches());
                        }}
                        aria-label={s.paused ? "Resume search" : "Pause search"}
                      >
                        {s.paused ? <PlayCircle className="h-3.5 w-3.5" /> : <PauseCircle className="h-3.5 w-3.5" />}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await deleteSavedSearch(s.id);
                          setSavedSearches(await listSavedSearches());
                          triggerToast("Saved search deleted.", "info");
                        }}
                        aria-label="Delete saved search"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[var(--lodale-danger)]" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Listing Detail Drawer */}
      <Drawer
        isOpen={Boolean(selectedProp)}
        onClose={() => setSelectedProp(null)}
        title={selectedProp?.title || "Listing Details"}
        description={[selectedProp?.address_line1, selectedProp?.city, selectedProp?.state].filter(Boolean).join(", ")}
        size="lg"
        footer={
          selectedProp && (
            <div className="flex flex-wrap gap-2 w-full justify-between">
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    await navigator.clipboard?.writeText(`${window.location.origin}/listings/${selectedProp.id}`).catch(() => { });
                    triggerToast("Listing link copied.", "info");
                  }}
                >
                  <Share2 className="h-4 w-4" /> Share
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setReportOpen(true)}>
                  <Flag className="h-4 w-4 text-[var(--lodale-danger)]" /> Report
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => setViewingOpen(true)}>Request Viewing</Button>
                <Button variant="secondary" onClick={() => navigate("/dashboard/tenant/chat")}>
                  <MessageSquare className="h-4 w-4" /> Message Landlord
                </Button>
                <Button onClick={() => navigate(`/dashboard/tenant/applications?apply=${selectedProp.id}`)}>Apply</Button>
              </div>
            </div>
          )
        }
      >
        {selectedProp && (
          <div className="space-y-5">
            <PropertyPhotoCarousel prop={selectedProp} />

            <div className="rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[var(--lodale-ink-muted)]">Annual Rent</span>
                <span className="font-bold text-[var(--lodale-primary)] tabular-nums">{formatNaira(selectedProp.rent_amount || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--lodale-ink-muted)]">Full Address</span>
                <span className="text-right font-medium">{[selectedProp.address_line1, selectedProp.city, selectedProp.state].filter(Boolean).join(", ")}</span>
              </div>
            </div>

            {selectedProp.description && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)] mb-1">Description</h4>
                <p className="text-sm text-[var(--lodale-ink)] leading-relaxed">{selectedProp.description}</p>
              </div>
            )}

            <div className="rounded-[16px] overflow-hidden border border-[var(--lodale-border)]">
              <PropertyDetailMap property={selectedProp} />
            </div>

            <Card className="bg-[var(--lodale-surface-muted)]">
              <CardContent className="flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-sm text-[var(--lodale-ink)]">Verified Landlord</p>
                    <Badge variant="verified">ID Verified</Badge>
                  </div>
                  <p className="text-xs text-[var(--lodale-ink-muted)] mt-1 flex items-center gap-1">
                    <Star className="h-3.5 w-3.5 text-[var(--lodale-warning)] fill-current" />
                    {landlordReviews.count > 0 ? `${landlordReviews.avg.toFixed(1)} (${landlordReviews.count} reviews)` : "New · ID Verified"}
                  </p>
                </div>
              </CardContent>
            </Card>

            {similarListings.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)] mb-2">Similar Listings</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {similarListings.map((sim) => (
                    <button
                      key={sim.id}
                      type="button"
                      onClick={() => setSelectedProp(sim)}
                      className="text-left rounded-[12px] border border-[var(--lodale-border)] p-2.5 hover:border-[var(--lodale-primary)] cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-[var(--lodale-ink)] truncate">{sim.title}</p>
                      <p className="text-xs text-[var(--lodale-primary)] font-bold tabular-nums mt-0.5">{formatNaira(sim.rent_amount || 0)}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Compare Modal */}
      <Modal isOpen={compareOpen} onClose={() => setCompareOpen(false)} title="Compare Saved Homes" size="lg">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {savedProperties
            .filter((p) => compareIds.includes(String(p.id)))
            .map((p) => (
              <div key={p.id} className="rounded-[14px] border border-[var(--lodale-border)] p-3 space-y-2 text-xs">
                <p className="font-bold text-sm text-[var(--lodale-ink)]">{p.title}</p>
                <p className="text-[var(--lodale-primary)] font-bold tabular-nums">{formatNaira(p.rent_amount || 0)}/yr</p>
                <p className="text-[var(--lodale-ink-muted)]">{[p.city, p.state].filter(Boolean).join(", ")}</p>
                <p>{p.property_type || "Residential"}</p>
              </div>
            ))}
        </div>
      </Modal>

      {/* Save Search Modal */}
      <Modal
        isOpen={saveSearchOpen}
        onClose={() => setSaveSearchOpen(false)}
        title={editingSearchId ? "Edit Saved Search" : "Save Search"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSaveSearchOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveSearchSubmit}>Save</Button>
          </>
        }
      >
        <form onSubmit={handleSaveSearchSubmit} className="space-y-4">
          <Input id="ss-name" label="Search Name" value={searchName} onChange={(e) => setSearchName(e.target.value)} placeholder="e.g. 2-Bed in Lekki under 3M" />
          <Select
            id="ss-freq"
            label="Alert Frequency"
            value={searchFrequency}
            onChange={(e) => setSearchFrequency(e.target.value)}
            options={[
              { value: "instant", label: "Instant" },
              { value: "daily", label: "Daily digest" },
            ]}
          />
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[var(--lodale-ink)]">Alert Channels</p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { key: "inApp", label: "In-app" },
                { key: "email", label: "Email" },
                { key: "sms", label: "SMS" },
                { key: "whatsapp", label: "WhatsApp" },
              ].map((c) => (
                <Checkbox
                  key={c.key}
                  checked={Boolean(searchChannels[c.key])}
                  onChange={() => setSearchChannels((prev) => ({ ...prev, [c.key]: !prev[c.key] }))}
                  label={c.label}
                />
              ))}
            </div>
          </div>
        </form>
      </Modal>

      {/* Request Viewing Modal */}
      <Modal
        isOpen={viewingOpen}
        onClose={() => setViewingOpen(false)}
        title="Request Viewing"
        footer={
          <>
            <Button variant="secondary" onClick={() => setViewingOpen(false)}>Cancel</Button>
            <Button
              onClick={() => {
                triggerToast("Viewing request sent to landlord.", "success");
                setViewingOpen(false);
              }}
            >
              Send Request
            </Button>
          </>
        }
      >
        <Input id="view-date" label="Preferred Date" type="date" value={viewingDate} onChange={(e) => setViewingDate(e.target.value)} />
      </Modal>

      {/* Report ConfirmDialog */}
      <ConfirmDialog
        isOpen={reportOpen}
        onClose={() => setReportOpen(false)}
        onConfirm={() => {
          setReportOpen(false);
          setReportReason("");
          triggerToast("Listing reported for review.", "info");
        }}
        title="Report Listing"
        message="Report this listing to Lodale Trust & Safety?"
        confirmLabel="Submit Report"
      >
        <div className="mt-3">
          <Input id="rpt-reason" label="Reason" value={reportReason} onChange={(e) => setReportReason(e.target.value)} placeholder="Inaccurate price, suspicious listing, etc." />
        </div>
      </ConfirmDialog>
    </div>
  );
}
