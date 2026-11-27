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
  formatPropertyType,
  Input,
  Modal,
  PageHeader,
  Select,
  SkeletonCard,
  Switch,
  Tabs,
} from "../../components/ui";
import PropertyDetailMap from "../../components/PropertyDetailMap";
import { propertyService } from "../../services/propertyService";
import { ratingService } from "../../services/ratingService";
import { apiClient } from "../../lib/apiClient";
import { triggerToast } from "../../context/ToastContext";

function channelsObjToArray(obj) {
  const map = { inApp: "in_app", email: "email", sms: "sms", whatsapp: "whatsapp" };
  const list = Object.entries(obj || {})
    .filter(([, enabled]) => Boolean(enabled))
    .map(([k]) => map[k])
    .filter(Boolean);
  return list.length > 0 ? list : ["in_app"];
}

function channelsArrayToObj(arr) {
  const list = Array.isArray(arr) ? arr : ["in_app"];
  return {
    inApp: list.includes("in_app"),
    email: list.includes("email"),
    sms: list.includes("sms"),
    whatsapp: list.includes("whatsapp"),
  };
}

function normalizeSavedSearch(s) {
  return {
    ...s,
    alertsEnabled: Boolean(s.alerts_enabled ?? s.alertsEnabled ?? true),
    paused: Boolean(s.paused_at || s.paused),
    autoPausedReason: s.pause_reason || "",
    channels: Array.isArray(s.channels) ? channelsArrayToObj(s.channels) : s.channels || { inApp: true },
  };
}

const AMENITY_KEYS = [
  { key: "generator", label: "Generator" },
  { key: "borehole", label: "Borehole" },
  { key: "security", label: "Security" },
  { key: "prepaid_meter", label: "Prepaid meter" },
  { key: "furnished", label: "Furnished" },
];

function getImages(prop) {
  if (Array.isArray(prop?.gallery_images) && prop.gallery_images.length > 0) return prop.gallery_images;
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
  const [savedMeta, setSavedMeta] = useState({});
  const [savedSearches, setSavedSearches] = useState([]);

  // Filters
  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState("all");
  const [lgaFilter, setLgaFilter] = useState("");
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

  const fetchSavedSearches = useCallback(async () => {
    const res = await apiClient("/searches").catch(() => []);
    return (Array.isArray(res) ? res : []).map(normalizeSavedSearch);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [propsRes, savedRes, searchesRes] = await Promise.all([
        propertyService.getProperties().catch(() => []),
        propertyService.getSavedProperties().catch(() => []),
        fetchSavedSearches(),
      ]);
      const propList = Array.isArray(propsRes) ? propsRes : propsRes?.properties || [];
      setProperties(propList);
      const savedList = Array.isArray(savedRes) ? savedRes : savedRes?.properties || [];
      setSavedIds(new Set(savedList.map((s) => String(s.property_id || s.id))));
      const metaMap = {};
      for (const s of savedList) {
        const pid = String(s.property_id || s.id);
        metaMap[pid] = {
          note: s.note || "",
          priceAlert: Boolean(s.price_alert ?? s.priceAlert),
        };
      }
      setSavedMeta(metaMap);
      setSavedSearches(searchesRes);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load property listings."));
    } finally {
      setLoading(false);
    }
  }, [fetchSavedSearches]);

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
        if (typeFilter !== "all") {
          const pt = String(p.property_type || "").toLowerCase();
          if (pt !== typeFilter && !pt.includes(typeFilter)) return false;
        }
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
  }, [properties, query, stateFilter, lgaFilter, typeFilter, amenities, sortBy]);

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
      const payload = {
        name: searchName.trim(),
        filters: { query, stateFilter, lgaFilter, typeFilter, amenities },
        channels: channelsObjToArray(searchChannels),
        frequency: searchFrequency,
        alertsEnabled: true,
      };
      if (editingSearchId) {
        await apiClient(`/searches/${editingSearchId}`, { method: "PATCH", body: payload });
      } else {
        await apiClient("/searches", { method: "POST", body: payload });
      }
      setSavedSearches(await fetchSavedSearches());
      setSaveSearchOpen(false);
      setEditingSearchId(null);
      setSearchName("");
      triggerToast("Saved search updated.", "success");
    } catch (errSave) {
      triggerToast(errorMessage(errSave, "Unable to save search."), "error");
    }
  };

  const updateSavedMeta = async (propId, patch) => {
    const pid = String(propId);
    setSavedMeta((prev) => ({
      ...prev,
      [pid]: { ...(prev[pid] || {}), ...patch },
    }));
    try {
      await apiClient(`/properties/${pid}/save-meta`, {
        method: "PATCH",
        body: patch,
      });
    } catch (errMeta) {
      triggerToast(errorMessage(errMeta, "Failed to update saved property details."), "error");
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
              <h3 className="font-sans text-base font-bold text-[var(--lodale-ink)] truncate">{prop.title}</h3>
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
                {rent > 0 ? `${formatNaira(rent)}/yr${Number(prop.units_count) > 1 ? " per unit" : ""}` : "Price on request"}
              </p>
              {prop.rent_collection === "instalments" && (
                <Badge variant="info">Instalments available</Badge>
              )}
            </div>
            {(Number(prop.bedrooms) > 0 || Number(prop.bathrooms) > 0) && (
              <p className="text-xs text-[var(--lodale-ink-muted)]">
                {[
                  formatPropertyType(prop.property_type, ""),
                  Number(prop.units_count) > 1
                    ? `${prop.units_count} Units (${prop.vacant_units_count ?? prop.units_count} vacant)`
                    : prop.is_occupied
                      ? "Occupied"
                      : "",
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
                onChange={(e) => {
                  const val = e.target.value;
                  setSavedMeta((prev) => ({ ...prev, [String(prop.id)]: { ...(prev[String(prop.id)] || {}), note: val } }));
                }}
                onBlur={(e) => updateSavedMeta(prop.id, { note: e.target.value })}
              />
              <div className="flex items-center justify-between gap-2">
                <Switch
                  checked={Boolean(meta.priceAlert)}
                  onChange={(val) => updateSavedMeta(prop.id, { priceAlert: val })}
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
            activeCount={
              [stateFilter !== "all", Boolean(lgaFilter), typeFilter !== "all", sortBy !== "newest"].filter(Boolean).length + amenities.length
            }
            onClear={() => {
              setQuery("");
              setStateFilter("all");
              setLgaFilter("");
              setTypeFilter("all");
              setSortBy("newest");
              setAmenities([]);
            }}
            moreContent={
              <div className="space-y-3">
                <Input id="srch-lga" label="LGA / Area" value={lgaFilter} onChange={(e) => setLgaFilter(e.target.value)} placeholder="e.g. Katampe, Lekki" />
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--lodale-ink-muted)]">Amenities</p>
                  <div className="grid grid-cols-1 gap-2">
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
              </div>
            }
          >
            <div className="w-full md:w-36">
              <Select id="srch-state" label="State" value={stateFilter} onChange={(e) => setStateFilter(e.target.value)} options={stateOptions} />
            </div>
            <div className="w-full md:w-36">
              <Select
                id="srch-type"
                label="Property type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                options={[
                  { value: "all", label: "All Types" },
                  { value: "single_house", label: "Single house" },
                  { value: "apartment_building", label: "Apartment building" },
                  { value: "estate", label: "Gated estate" },
                  { value: "hostel", label: "Student hostel" },
                  { value: "boys_quarters", label: "Boys quarters (BQ)" },
                  { value: "commercial_building", label: "Commercial building" },
                ]}
              />
            </div>
            <div className="w-full md:w-40">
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
            text="Try widening your search or clearing filters."
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setQuery("");
                  setStateFilter("all");
                  setLgaFilter("");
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
                          try {
                            await apiClient(`/searches/${s.id}`, { method: "PATCH", body: { alertsEnabled: val } });
                            setSavedSearches(await fetchSavedSearches());
                          } catch (errUpd) {
                            triggerToast(errorMessage(errUpd, "Failed to update search."), "error");
                          }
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
                          try {
                            await apiClient(`/searches/${s.id}`, { method: "PATCH", body: { paused: !s.paused } });
                            setSavedSearches(await fetchSavedSearches());
                          } catch (errPause) {
                            triggerToast(errorMessage(errPause, "Failed to update search."), "error");
                          }
                        }}
                        aria-label={s.paused ? "Resume search" : "Pause search"}
                      >
                        {s.paused ? <PlayCircle className="h-3.5 w-3.5" /> : <PauseCircle className="h-3.5 w-3.5" />}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          try {
                            await apiClient(`/searches/${s.id}`, { method: "DELETE" });
                            setSavedSearches(await fetchSavedSearches());
                            triggerToast("Saved search deleted.", "info");
                          } catch (errDel) {
                            triggerToast(errorMessage(errDel, "Failed to delete search."), "error");
                          }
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
                <Button variant="ghost" size="sm" onClick={() => navigate(`/listings/${selectedProp.id}`)}>
                  Full Listing
                </Button>
                <Button variant="secondary" onClick={() => setViewingOpen(true)}>Request Viewing</Button>
                <Button variant="secondary" onClick={() => navigate("/dashboard/tenant/chat")}>
                  <MessageSquare className="h-4 w-4" /> Message Landlord
                </Button>
                {!selectedProp.is_occupied && (
                  <Button onClick={() => navigate(`/dashboard/tenant/applications?apply=${selectedProp.id}`)}>Apply</Button>
                )}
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
                <span className="font-bold text-[var(--lodale-primary)] tabular-nums">
                  {formatNaira(selectedProp.rent_amount || 0)}/yr{Number(selectedProp.units_count) > 1 ? " per unit" : ""}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--lodale-ink-muted)]">Full Address</span>
                <span className="text-right font-medium">{[selectedProp.address_line1, selectedProp.city, selectedProp.state].filter(Boolean).join(", ")}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--lodale-ink-muted)]">Property type</span>
                <span className="text-right font-medium">{formatPropertyType(selectedProp.property_type, "Residential")}</span>
              </div>
              {Number(selectedProp.units_count) > 1 && (
                <div className="flex justify-between">
                  <span className="text-[var(--lodale-ink-muted)]">Units</span>
                  <span className="text-right font-medium">
                    {selectedProp.units_count} units ({selectedProp.vacant_units_count ?? selectedProp.units_count} vacant)
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[var(--lodale-ink-muted)]">Layout</span>
                <span className="text-right font-medium">
                  {selectedProp.bedrooms || 1} {Number(selectedProp.bedrooms) === 1 ? "Bed" : "Beds"} · {selectedProp.bathrooms || 1} {Number(selectedProp.bathrooms) === 1 ? "Bath" : "Baths"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--lodale-ink-muted)]">Minimum income</span>
                <span className="text-right font-medium">{selectedProp.minimum_income_required || "No Minimum Income"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--lodale-ink-muted)]">Guarantor</span>
                <span className="text-right font-medium">{selectedProp.requires_guarantor ? "Required" : "Not required"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--lodale-ink-muted)]">Employment</span>
                <span className="text-right font-medium">{selectedProp.employment_requirement || "Any Employment"}</span>
              </div>
              {selectedProp.available_from && (
                <div className="flex justify-between">
                  <span className="text-[var(--lodale-ink-muted)]">Available from</span>
                  <span className="text-right font-medium">
                    {new Date(selectedProp.available_from).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                  </span>
                </div>
              )}
            </div>

            {Array.isArray(selectedProp.units) && selectedProp.units.length > 1 && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)] mb-2">
                  Available Units ({selectedProp.vacant_units_count ?? selectedProp.units.length} of {selectedProp.units.length} vacant)
                </h4>
                <div className="divide-y divide-[var(--lodale-border)] rounded-[14px] border border-[var(--lodale-border)] px-3.5 max-h-64 overflow-y-auto">
                  {selectedProp.units.map((u, idx) => {
                    const isUnitVacant = String(u.status || u.occupancy || "vacant").toLowerCase() === "vacant";
                    return (
                      <div key={u.id || idx} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {Array.isArray(u.images) && u.images[0] ? (
                            <img src={u.images[0]} alt={u.unit_name} className="h-9 w-11 rounded-[6px] object-cover shrink-0" />
                          ) : (
                            <div className="h-9 w-11 rounded-[6px] bg-[var(--lodale-surface-muted)] flex items-center justify-center shrink-0">
                              <Home className="h-4 w-4 text-[var(--lodale-ink-muted)]" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-[var(--lodale-ink)] truncate">{u.unit_name || `Unit ${idx + 1}`}</p>
                            <p className="text-[11px] text-[var(--lodale-ink-muted)]">
                              {u.bedrooms || 1} {Number(u.bedrooms) === 1 ? "Bed" : "Beds"} · {u.bathrooms || 1} {Number(u.bathrooms) === 1 ? "Bath" : "Baths"} · {formatNaira(u.rent_amount || selectedProp.rent_amount || 0)}/yr
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Badge variant={isUnitVacant ? "verified" : "neutral"}>
                            {isUnitVacant ? "Vacant" : "Occupied"}
                          </Badge>
                          {isUnitVacant && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => navigate(`/dashboard/tenant/applications?apply=${selectedProp.id}&unit=${encodeURIComponent(u.unit_name || "")}`)}
                            >
                              Apply
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {Array.isArray(selectedProp.amenities) && selectedProp.amenities.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)] mb-2">Amenities</h4>
                <div className="flex flex-wrap gap-1.5">
                  {selectedProp.amenities.map((a) => (
                    <Badge key={a} variant="info">{a}</Badge>
                  ))}
                </div>
              </div>
            )}

            {Array.isArray(selectedProp.house_rules) && selectedProp.house_rules.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)] mb-2">House rules</h4>
                <div className="flex flex-wrap gap-1.5">
                  {selectedProp.house_rules.map((r) => (
                    <Badge key={r} variant="neutral">{r}</Badge>
                  ))}
                </div>
              </div>
            )}

            {selectedProp.description && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)] mb-1">Description</h4>
                <p className="text-sm text-[var(--lodale-ink)] leading-relaxed">{selectedProp.description}</p>
              </div>
            )}

            <div className="rounded-[16px] overflow-hidden border border-[var(--lodale-border)]">
              <PropertyDetailMap
                latitude={selectedProp.latitude}
                longitude={selectedProp.longitude}
                title={selectedProp.title}
                address={selectedProp.address_line1 || selectedProp.address || ""}
                city={selectedProp.city || ""}
                state={selectedProp.state || ""}
              />
            </div>

            <Card className="bg-[var(--lodale-surface-muted)]">
              <CardContent className="flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-sm text-[var(--lodale-ink)]">
                      {selectedProp.landlord_name || selectedProp.landlord?.name || "Verified Landlord"}
                    </p>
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
                <p>{formatPropertyType(p.property_type, "Residential")}</p>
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
