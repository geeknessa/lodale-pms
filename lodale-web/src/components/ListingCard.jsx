import { Link } from "react-router-dom";
import { BedDouble, Bath, Building2 } from "lucide-react";
import { formatPropertyType } from "./ui/utils";

export default function ListingCard({ listing }) {
  const imgUrl =
    listing.image ||
    listing.cover_image ||
    (Array.isArray(listing.gallery_images) && listing.gallery_images[0]) ||
    "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=800&q=80";

  const unitsCount =
    Number(listing.units_count) ||
    Number(listing.unitsCount) ||
    (Array.isArray(listing.units) ? listing.units.length : 1);
  const isMultiUnit = unitsCount > 1;
  const vacantCount =
    listing.vacant_units_count !== undefined
      ? Number(listing.vacant_units_count)
      : isMultiUnit && Array.isArray(listing.units)
        ? listing.units.filter((u) => String(u.status || u.occupancy || "vacant").toLowerCase() === "vacant").length
        : listing.is_occupied
          ? 0
          : unitsCount;
  const bedsCount = Number(listing.bedrooms || listing.beds || 1);
  const bathsCount = Number(listing.bathrooms || listing.baths || 1);
  const typeLabel = formatPropertyType(listing.property_type || listing.type, "");
  const isFullyOccupied = Boolean(listing.is_occupied || vacantCount === 0);

  return (
    <Link
      to={`/listings/${listing.id}`}
      className="group block overflow-hidden rounded-2xl border border-ink-200 dark:border-white/10 bg-white dark:bg-[#07130D] transition-all duration-300 ease-out hover:-translate-y-2 hover:shadow-xl hover:border-moss-500/50 dark:hover:border-[#E5C583]/50 cursor-pointer text-left"
    >
      {/* Photography — tall, edge-to-edge */}
      <div className="relative w-full aspect-[4/3] overflow-hidden bg-[#e8e4dd]">
        <img
          src={imgUrl}
          alt={listing.title}
          loading="lazy"
          className="w-full h-full object-cover object-center block transition-transform duration-500 group-hover:scale-105"
          onError={(e) => {
            e.target.onerror = null;
            e.target.src =
              "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=800&q=80";
          }}
        />
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
          {typeLabel && (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-black/65 text-white backdrop-blur-sm">
              {typeLabel}
            </span>
          )}
          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider backdrop-blur-sm ${
              isFullyOccupied
                ? "bg-amber-600/90 text-white"
                : "bg-emerald-600/90 text-white"
            }`}
          >
            {isFullyOccupied
              ? "Occupied"
              : isMultiUnit
                ? `${vacantCount} of ${unitsCount} vacant`
                : "Available"}
          </span>
        </div>
      </div>

      {/* Metadata — below the photo */}
      <div className="p-4">
        {/* Location */}
        <p className="m-0 mb-1 font-sans text-[11px] font-medium tracking-wider uppercase text-ink-500 dark:text-white/45 truncate">
          {listing.location || [listing.address_line1, listing.city, listing.state].filter(Boolean).join(", ") || "Nigeria"}
        </p>

        {/* Title + Price */}
        <div className="flex items-start justify-between gap-2 mb-2">
          <h3 className="m-0 font-sans text-base font-semibold leading-snug text-[#1C1917] dark:text-white/90 group-hover:text-moss-700 dark:group-hover:text-[#E5C583] transition-colors duration-200 truncate">
            {listing.title}
          </h3>
          <div className="text-right shrink-0">
            <span className="font-sans text-[13px] font-semibold whitespace-nowrap text-moss-700 dark:text-[#E5C583] block">
              {listing.price ||
                (listing.rent_amount
                  ? `₦${Number(listing.rent_amount).toLocaleString()}/yr`
                  : "")}
            </span>
            {isMultiUnit && (
              <span className="block text-[10px] text-ink-400 dark:text-white/40">per unit</span>
            )}
          </div>
        </div>

        {/* Beds / Baths + Units + Landlord */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-[11.5px] text-ink-500 dark:text-white/50">
          {isMultiUnit && (
            <span className="inline-flex items-center gap-1 font-medium text-ink-700 dark:text-white/75">
              <Building2 className="w-3 h-3" />
              {unitsCount} Units
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <BedDouble className="w-3 h-3" />
            {bedsCount} {bedsCount === 1 ? "Bed" : "Beds"}
          </span>
          <span className="inline-flex items-center gap-1">
            <Bath className="w-3 h-3" />
            {bathsCount} {bathsCount === 1 ? "Bath" : "Baths"}
          </span>
          <span className="ml-auto opacity-80 max-w-[120px] overflow-hidden text-ellipsis whitespace-nowrap">
            {listing.landlord?.name || listing.landlord_name || "Verified Owner"}
          </span>
        </div>
      </div>
    </Link>
  );
}
