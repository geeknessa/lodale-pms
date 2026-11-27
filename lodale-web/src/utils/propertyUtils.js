import { formatCurrency } from "./formatters";
import { propertyService } from "../services/propertyService";
import { safeSetItem, safeSetJSON } from "./safeStorage";

const PRESET_PHOTOS = [
  { label: "Modern Villa", url: "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=800&q=80" },
  { label: "Luxury Apartment", url: "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=800&q=80" },
  { label: "Gated Residency", url: "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=800&q=80" },
  { label: "Cozy Studio", url: "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=80" },
];

export const COMMON_AMENITIES = [
  "Prepaid Meter",
  "24/7 Security",
  "24/7 Power / Generator",
  "Clean Water / Borehole",
  "Air Conditioning",
  "Parking Space",
  "Fitted Kitchen",
  "POP Ceiling",
  "Swimming Pool",
  "Gym / Fitness Facility",
  "Balcony",
  "CCTV Surveillance",
];

export const AMENITY_CATEGORIES = [
  {
    title: "Security & Access",
    items: ["24/7 Security", "CCTV Surveillance", "Gated Security", "Electric Fence", "Access Control Gate", "Security Post / Guard"]
  },
  {
    title: "Power & Utilities",
    items: ["24/7 Power / Generator", "Prepaid Meter", "Solar Power System", "Clean Water / Borehole", "Water Treatment Plant", "Inverter System"]
  },
  {
    title: "Comfort & Interior",
    items: ["Air Conditioning", "Fitted Kitchen", "Water Heater", "POP Ceiling", "Balcony", "En-suite Bathrooms", "Elevator", "Furnished Interior"]
  },
  {
    title: "Leisure & Facilities",
    items: ["Parking Space", "Swimming Pool", "Gym / Fitness Facility", "Children Play Area", "Clubhouse", "Compound Lawn / Garden"]
  }
];

export async function handlePropertySubmit({
  e,
  address: addressVal = "",
  stateName,
  cityName,
  bathrooms,
  description,
  selectedAmenities = [],
  docType = "Deed of Assignment",
  docName,
  docDataUrl,
  propertyPhoto, // legacy fallback
  displayName,
  propertyPhotos = [],
  coverPhoto = "",
  rules = "",
  requiredIncomeRange = "No Minimum Income",
  requiresGuarantor = true,
  employmentRequirement = "Any Employment",
  selectedHouseRules = [],
  rentCycle,
  propertyTypeVal,
  latitudeVal,
  longitudeVal,
  blocksList = [],
  unitsList = [],
  isMultiUnit = false,
  setFormError,
  setIsSubmitted,
  editId = null,
  occupied = false,
  tenantName = "",
  tenantContact = "",
  leaseStartDate = "",
  availableFrom = ""
}) {
  if (e && typeof e.preventDefault === "function") {
    e.preventDefault();
  }
  if (setFormError) setFormError("");

  const target = e?.target;
  const elements = target?.elements || target || {};
  const getVal = (field) => {
    const el = elements[field];
    if (!el) return "";
    if (typeof el.value === "string") return el.value.trim();
    if (typeof el === "string") return el.trim();
    return "";
  };

  const address = (addressVal || getVal("address")).trim();
  const rawType = (propertyTypeVal || getVal("type") || "single_house").trim();
  const rent = getVal("rent") || "0";
  const bedrooms = getVal("bedrooms") || "1";
  const bathsVal = getVal("bathrooms") || bathrooms || "1";

  const cityInput = getVal("city");
  const cityVal = (cityInput || cityName || "").trim();

  const stateInput = getVal("state");
  const stateVal = (stateInput || stateName || "").trim();

  const descVal = (getVal("description") || description || "").trim();

  const parseNumeric = (val, defaultVal = 1) => {
    if (typeof val === "number" && !isNaN(val)) return Math.floor(val);
    if (!val) return defaultVal;
    const match = String(val).match(/\d+/);
    return match ? parseInt(match[0], 10) : defaultVal;
  };

  const numericRent = Number(String(rent).replace(/[^0-9]/g, "")) || 0;
  const numericBedrooms = parseNumeric(bedrooms, 1);
  const numericBathrooms = parseNumeric(bathsVal, 1);

  if (!displayName && !address) {
    setFormError("Property Name / Title and Address are required.");
    return false;
  }
  if (!address) {
    setFormError("Property Address / Street Location is required.");
    return false;
  }
  if (!cityInput && !cityName) {
    setFormError("City / Area is required.");
    return false;
  }
  if (!rawType) {
    setFormError("Property Type is required.");
    return false;
  }

  // If single unit property, check rent/bedrooms/bathrooms
  if (!isMultiUnit && (!unitsList || unitsList.length === 0)) {
    if (!rent || isNaN(numericRent) || numericRent <= 0) {
      setFormError("A valid Rent Amount is required.");
      return false;
    }
  }

  if (isMultiUnit && (!unitsList || unitsList.length === 0)) {
    setFormError("Please add at least one unit to your multi-unit property.");
    return false;
  }

  if (!docName || !docName.trim()) {
    setFormError("Please upload your proof of ownership or management legal document (PDF / Image) before submitting.");
    return false;
  }
  if (!propertyPhoto && (!propertyPhotos || propertyPhotos.length === 0)) {
    setFormError("Please attach at least one property photo before submitting.");
    return false;
  }

  const cleanDocType = (docType || "").trim() || "Ownership Proof";
  const ownershipDocString = `${cleanDocType} (${docName})`;
  let storedUserId = "";
  try {
    const parsed = JSON.parse(sessionStorage.getItem("lodale_user") || localStorage.getItem("lodale_user") || "{}");
    storedUserId = parsed.id || parsed.userId || "";
  } catch { /* ignore parse error */ }

  const dbUserId = sessionStorage.getItem("db_user_id") || localStorage.getItem("db_user_id") || sessionStorage.getItem("userId") || storedUserId || "";

  const amenitiesList = selectedAmenities.length > 0 ? selectedAmenities : [];
  const sanitizedType = rawType.toLowerCase().replace(/\s+/g, "_");

  // Calculate starting rent & max bedrooms/bathrooms for multi-unit summaries
  let minRent = numericRent;
  let summaryBeds = numericBedrooms;
  let summaryBaths = numericBathrooms;
  let summaryPeriodRaw = rentCycle || "annual";
  if (unitsList.length > 0) {
    const rents = unitsList.map(u => Number(u.rent_amount) || 0).filter(r => r > 0);
    if (rents.length > 0) minRent = Math.min(...rents);
    const beds = unitsList.map(u => Number(u.bedrooms) || 0).filter(b => b > 0);
    if (beds.length > 0) summaryBeds = Math.max(...beds);
    const baths = unitsList.map(u => Number(u.bathrooms) || 0).filter(b => b > 0);
    if (baths.length > 0) summaryBaths = Math.max(...baths);
    if (unitsList[0]?.rent_period || unitsList[0]?.payment_plan) {
      summaryPeriodRaw = unitsList[0].rent_period || unitsList[0].payment_plan;
    }
  }
  const summaryPeriodLower = String(summaryPeriodRaw || "annual").trim().toLowerCase();
  const normalizedSummaryPeriod =
    summaryPeriodLower === "annually" || summaryPeriodLower === "yearly" ? "annual"
      : summaryPeriodLower === "bi-annual" || summaryPeriodLower === "bi-annually" || summaryPeriodLower === "biannual" ? "bi_annual"
        : summaryPeriodLower || "annual";
  const priceSuffix = normalizedSummaryPeriod === "monthly" ? "/mo" : "/yr";

  const readableType = sanitizedType.replace(/_/g, ' ');
  const sentenceType = readableType.charAt(0).toUpperCase() + readableType.slice(1);
  const finalDescription = descVal || `${sentenceType} located at ${address}, ${cityVal}. Total units: ${unitsList.length || 1}.`;

  const propertyPayload = {
    title: displayName || address,
    description: finalDescription,
    address_line1: address,
    city: cityVal,
    state: stateVal,
    rent_amount: minRent,
    rent_period: normalizedSummaryPeriod,
    bedrooms: summaryBeds,
    bathrooms: summaryBaths,
    property_type: sanitizedType,
    latitude: latitudeVal ? Number(latitudeVal) : null,
    longitude: longitudeVal ? Number(longitudeVal) : null,
    amenities: amenitiesList,
    rules: rules || (selectedHouseRules.length > 0 ? selectedHouseRules.join(", ") : ""),
    minimum_income_required: requiredIncomeRange || "No Minimum Income",
    requires_guarantor: Boolean(requiresGuarantor),
    employment_requirement: employmentRequirement || "Any Employment",
    house_rules: selectedHouseRules,
    ownership_doc: ownershipDocString,
    ownership_doc_url: docDataUrl,
    ownership_doc_type: cleanDocType,
    cover_image: coverPhoto || (propertyPhotos.length > 0 ? propertyPhotos[0] : propertyPhoto) || PRESET_PHOTOS[0].url,
    images: propertyPhotos.length > 0 ? propertyPhotos : (propertyPhoto ? [propertyPhoto] : [PRESET_PHOTOS[0].url]),
    is_occupied: occupied,
    tenant_name: tenantName,
    tenant_contact: tenantContact,
    lease_start_date: leaseStartDate,
    available_from: availableFrom,
    blocks: blocksList,
    units: (unitsList.length > 0 ? unitsList : [
      {
        unit_name: "Main Unit",
        bedrooms: numericBedrooms,
        bathrooms: numericBathrooms,
        rent_amount: numericRent,
        rent_period: rentCycle || "annual",
        status: "vacant"
      }
    ]).map((u) => {
      const rawPlan = String(u.payment_plan || u.rent_period || rentCycle || "annual").trim().toLowerCase();
      const normalizedPlan =
        rawPlan === "annually" || rawPlan === "yearly" ? "annual"
          : rawPlan === "bi-annual" || rawPlan === "bi-annually" || rawPlan === "biannual" || rawPlan === "bi_annually" || rawPlan === "semi-annual" ? "bi_annual"
            : ["annual", "bi_annual", "quarterly", "monthly"].includes(rawPlan) ? rawPlan
              : "annual";
      return {
        ...u,
        payment_plan: normalizedPlan,
        rent_period: normalizedPlan,
      };
    }),
    ...(dbUserId ? { landlord_id: dbUserId } : {}),
  };

  let activeLandlordName = "Landlord Account";
  try {
    const rawUser = sessionStorage.getItem("currentUserProfile") || localStorage.getItem("currentUserProfile");
    if (rawUser) {
      const parsedUser = JSON.parse(rawUser);
      if (parsedUser.name || parsedUser.displayName) activeLandlordName = parsedUser.name || parsedUser.displayName;
    }
  } catch { /* ignore parse error */ }

  const newPropertyObj = {
    id: "prop-" + Date.now(),
    landlord_id: dbUserId,
    landlordId: dbUserId,
    landlordName: activeLandlordName,
    landlord: { id: dbUserId, name: activeLandlordName },
    title: displayName || address,
    location: `${address}${cityVal ? ', ' + cityVal : ''}${stateVal ? ', ' + stateVal : ''}`,
    address: address,
    city: cityVal,
    state: stateVal,
    price: formatCurrency(minRent) + priceSuffix,
    rent_amount: minRent,
    rent_period: normalizedSummaryPeriod,
    rawPrice: minRent,
    type: sanitizedType,
    property_type: sanitizedType,
    beds: summaryBeds,
    bedrooms: summaryBeds,
    baths: summaryBaths,
    bathrooms: summaryBaths,
    unitsCount: unitsList.length || 1,
    units_count: unitsList.length || 1,
    status: "Pending Approval",
    rawStatus: "pending_review",
    verificationStatus: "Under Verification",
    cover_image: coverPhoto || (propertyPhotos.length > 0 ? propertyPhotos[0] : propertyPhoto) || PRESET_PHOTOS[0].url,
    images: propertyPhotos.length > 0 ? propertyPhotos : (propertyPhoto ? [propertyPhoto] : [PRESET_PHOTOS[0].url]),
    description: finalDescription,
    amenities: amenitiesList,
    rules: rules || (selectedHouseRules.length > 0 ? selectedHouseRules.join(", ") : ""),
    minimum_income_required: requiredIncomeRange,
    requires_guarantor: requiresGuarantor,
    employment_requirement: employmentRequirement,
    house_rules: selectedHouseRules,
    ownershipDoc: ownershipDocString,
    blocks: blocksList,
    units: (unitsList.length > 0 ? unitsList : [
      {
        unit_name: "Main Unit",
        bedrooms: numericBedrooms,
        bathrooms: numericBathrooms,
        rent_amount: numericRent,
        rent_period: rentCycle || "annual",
        status: "vacant"
      }
    ]).map((u) => {
      const rawPlan = String(u.payment_plan || u.rent_period || rentCycle || "annual").trim().toLowerCase();
      const normalizedPlan =
        rawPlan === "annually" || rawPlan === "yearly" ? "annual"
          : rawPlan === "bi-annual" || rawPlan === "bi-annually" || rawPlan === "biannual" || rawPlan === "bi_annually" || rawPlan === "semi-annual" ? "bi_annual"
            : ["annual", "bi_annual", "quarterly", "monthly"].includes(rawPlan) ? rawPlan
              : "annual";
      return {
        ...u,
        payment_plan: normalizedPlan,
        rent_period: normalizedPlan,
      };
    }),
    createdAt: new Date().toISOString()
  };

  const payloadJson = JSON.stringify(propertyPayload);
  if (payloadJson.length > 50 * 1024 * 1024) {
    const errorMsg = "Total request size exceeds the maximum 50MB limit. Please compress or remove large images/documents before submitting.";
    if (typeof setFormError === 'function') setFormError(errorMsg);
    return false;
  }

  let backendProp = null;
  try {
    if (editId) {
      backendProp = await propertyService.updateProperty(editId, propertyPayload);
    } else {
      backendProp = await propertyService.createProperty(propertyPayload);
    }

    if (backendProp && backendProp.id) {
      newPropertyObj.id = backendProp.id;
      if (backendProp.status) {
        newPropertyObj.rawStatus = backendProp.status;
        const isLive = backendProp.status === 'active_vacant' || backendProp.status === 'approved' || backendProp.status === 'live';
        newPropertyObj.status = isLive ? "Live" : (backendProp.status === 'inactive' ? "Rejected" : "Pending Approval");
        newPropertyObj.verificationStatus = isLive ? "Approved" : "Under Verification";
      }
      if (backendProp.approval_type) newPropertyObj.approvalType = backendProp.approval_type;
      if (backendProp.verification_score !== undefined) newPropertyObj.verificationScore = backendProp.verification_score;
      if (backendProp.risk_level) newPropertyObj.riskLevel = backendProp.risk_level;
      if (backendProp.verification_results) newPropertyObj.verificationResults = backendProp.verification_results;
    }
  } catch (err) {
    console.error("Backend API property create error:", err);
    if (typeof setFormError === 'function') {
      setFormError(err.message || "Failed to save property to database. Please check your connection and try again.");
    }
    return false;
  }

  try {
    const targetTitle = (displayName || address || "").trim().toLowerCase();
    const currentUserId = dbUserId || sessionStorage.getItem("db_user_id") || sessionStorage.getItem("userId");
    const userEmail = (sessionStorage.getItem("lastLoggedInEmail") || "").toLowerCase();
    const userKey = "landlord_properties_" + (currentUserId || userEmail);

    const savedSession = sessionStorage.getItem(userKey);
    const existingSession = savedSession ? JSON.parse(savedSession) : [];

    let existingIdx = editId ? existingSession.findIndex(p => p.id === editId) : -1;
    if (existingIdx === -1 && targetTitle) {
      existingIdx = existingSession.findIndex(p => (p.title || p.location || "").trim().toLowerCase() === targetTitle);
    }

    if (existingIdx !== -1) {
      existingSession[existingIdx] = { ...existingSession[existingIdx], ...newPropertyObj, id: existingSession[existingIdx].id };
    } else {
      existingSession.unshift(newPropertyObj);
    }
    safeSetJSON("session", userKey, existingSession);

    // Clear legacy global localStorage cache to prevent cross-account leakage
    try { localStorage.removeItem("properties"); } catch { /* ignore */ }
    try { localStorage.removeItem("landlordProperties"); } catch { /* ignore */ }

    // Persist pending tenant invitation if occupied or tenant details provided
    if (occupied || tenantName || tenantContact) {
      // Backend handles leases and invitations.
      // A formal lease should be generated via leaseService or application flow instead of local storage mocking.
      console.info("Property created with tenant details. A formal lease should be generated via the Tenancy flow.");
    }

    window.dispatchEvent(new Event("storage"));
    window.dispatchEvent(new CustomEvent("propertyUpdated", { detail: { propertyId: editId || newPropertyObj.id, updatedProperty: backendProp || newPropertyObj } }));
  } catch (localErr) {
    console.warn("Failed to persist property locally:", localErr);
  }

  safeSetItem("session", "latestCreatedPropertyId", String(newPropertyObj.id));
  setIsSubmitted(true);
  return true;
}
