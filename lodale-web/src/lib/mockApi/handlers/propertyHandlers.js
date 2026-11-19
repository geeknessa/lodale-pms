import { saveDemoStore } from "../../demoStore";
import {
  MockHttpError,
  getAuthUser,
  nextId,
  parseRequestBody,
  requireAuth,
  resolveManagerOrLandlordScope,
} from "../helpers";

export function handlePropertyRoute(method, path, query, options, store) {
  const body = parseRequestBody(options);

  if (method === "GET" && path === "/properties") {
    let list = store.properties.filter((p) => p.status === "approved");
    const city = query.get("city");
    const search = query.get("search");
    const propertyType = query.get("propertyType");

    if (city && city.toLowerCase() !== "all") {
      list = list.filter((p) => String(p.city || "").toLowerCase().includes(city.toLowerCase()));
    }
    if (propertyType && propertyType.toLowerCase() !== "all") {
      list = list.filter((p) => String(p.property_type || p.type || "").toLowerCase() === propertyType.toLowerCase());
    }
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(
        (p) =>
          String(p.name || p.title || "").toLowerCase().includes(q) ||
          String(p.location || p.address || "").toLowerCase().includes(q) ||
          String(p.area || "").toLowerCase().includes(q)
      );
    }
    return list;
  }

  if (method === "GET" && path === "/properties/saved") {
    const user = requireAuth(options, store);
    const savedIds = store.savedPropertiesByUser?.[user.id] || [];
    return store.properties.filter((p) => savedIds.includes(p.id));
  }

  const landlordMatch = path.match(/^\/properties\/landlord\/([^/]+)$/);
  if (method === "GET" && landlordMatch) {
    const requestedLandlordId = decodeURIComponent(landlordMatch[1]);
    const user = getAuthUser(options, store);
    if (user?.role === "manager") {
      const scope = resolveManagerOrLandlordScope(user, options, store);
      const targetLandlordId = scope.landlordId || requestedLandlordId;
      return store.properties.filter(
        (p) =>
          String(p.landlord_id) === String(targetLandlordId) &&
          (!scope.propertyIds || scope.propertyIds.includes(p.id))
      );
    }
    return store.properties.filter((p) => String(p.landlord_id) === String(requestedLandlordId));
  }

  const saveMatch = path.match(/^\/properties\/([^/]+)\/save$/);
  if (saveMatch && (method === "POST" || method === "DELETE")) {
    const user = requireAuth(options, store);
    const propId = decodeURIComponent(saveMatch[1]);
    const current = store.savedPropertiesByUser[user.id] || [];
    if (method === "POST") {
      if (!current.includes(propId)) current.push(propId);
      store.savedPropertiesByUser[user.id] = current;
      saveDemoStore(store);
      return { success: true, message: "Property saved" };
    } else {
      store.savedPropertiesByUser[user.id] = current.filter((id) => id !== propId);
      saveDemoStore(store);
      return { success: true, message: "Property removed from saved list" };
    }
  }

  const statusMatch = path.match(/^\/properties\/([^/]+)\/status$/);
  if (method === "PATCH" && statusMatch) {
    requireAuth(options, store);
    const propId = decodeURIComponent(statusMatch[1]);
    const prop = store.properties.find((p) => p.id === propId);
    if (!prop) throw new MockHttpError(404, "Property not found.");
    prop.status = body.status || prop.status;
    if (body.reason) {
      prop.review_reasons = [body.reason];
    }
    saveDemoStore(store);
    return { message: "Property status updated", property: prop };
  }

  const reqDelMatch = path.match(/^\/properties\/([^/]+)\/request-deletion$/);
  if (method === "POST" && reqDelMatch) {
    const user = requireAuth(options, store);
    const propId = decodeURIComponent(reqDelMatch[1]);
    const prop = store.properties.find((p) => p.id === propId);
    if (!prop) throw new MockHttpError(404, "Property not found.");
    prop.deletion_requested = true;
    store.propertyRequests.unshift({
      id: nextId("preq"),
      property_id: prop.id,
      property_title: prop.title || prop.name,
      landlord_id: user.id,
      landlord_name: user.full_name,
      request_type: "deletion",
      reason: body.reason || "Requested by landlord",
      status: "pending",
      created_at: new Date().toISOString(),
    });
    saveDemoStore(store);
    return { message: "Deletion request submitted for admin review.", property: prop };
  }

  const reqSuspMatch = path.match(/^\/properties\/([^/]+)\/request-suspension$/);
  if (method === "POST" && reqSuspMatch) {
    const user = requireAuth(options, store);
    const propId = decodeURIComponent(reqSuspMatch[1]);
    const prop = store.properties.find((p) => p.id === propId);
    if (!prop) throw new MockHttpError(404, "Property not found.");
    prop.suspension_requested = true;
    store.propertyRequests.unshift({
      id: nextId("preq"),
      property_id: prop.id,
      property_title: prop.title || prop.name,
      landlord_id: user.id,
      landlord_name: user.full_name,
      request_type: "suspension",
      reason: body.reason || "Requested by landlord",
      status: "pending",
      created_at: new Date().toISOString(),
    });
    saveDemoStore(store);
    return { message: "Suspension request submitted for admin review.", property: prop };
  }

  const idMatch = path.match(/^\/properties\/([^/]+)$/);
  if (idMatch) {
    const propId = decodeURIComponent(idMatch[1]);
    if (method === "GET") {
      const prop = store.properties.find((p) => p.id === propId);
      if (!prop) throw new MockHttpError(404, "Property not found.");
      return prop;
    }
    if (method === "PUT") {
      requireAuth(options, store);
      const idx = store.properties.findIndex((p) => p.id === propId);
      if (idx === -1) throw new MockHttpError(404, "Property not found.");
      store.properties[idx] = { ...store.properties[idx], ...body, id: propId };
      saveDemoStore(store);
      return store.properties[idx];
    }
    if (method === "DELETE") {
      requireAuth(options, store);
      const idx = store.properties.findIndex((p) => p.id === propId);
      if (idx === -1) throw new MockHttpError(404, "Property not found.");
      const [removed] = store.properties.splice(idx, 1);
      store.recycleBin.deletedProperties.unshift({
        id: removed.id,
        title: removed.title || removed.name,
        city: removed.city,
        landlord_name: removed.landlordName,
        deleted_at: new Date().toISOString(),
        restoration_fee: 15000,
      });
      saveDemoStore(store);
      return { message: "Property moved to recycle bin." };
    }
  }

  if (method === "POST" && path === "/properties") {
    const user = requireAuth(options, store);
    const newProp = {
      id: nextId("prop"),
      landlord_id: user.role === "manager" ? resolveManagerOrLandlordScope(user, options, store).landlordId : user.id,
      landlordName: user.full_name || `${user.first_name} ${user.last_name}`.trim(),
      ...body,
      name: body.name || body.title || "New Property",
      title: body.title || body.name || "New Property",
      rent: Number(body.rent || body.price || 0),
      price: Number(body.price || body.rent || 0),
      status: "pending",
      approval_type: "auto_queue",
      auto_approve_at: new Date(Date.now() + 24 * 3600000).toISOString(),
      verification_score: 85,
      risk_level: "low",
      blocks: body.blocks || [],
      units: body.units || [],
      amenities: body.amenities || [],
      images: body.images || [],
      cover_image: body.cover_image || body.images?.[0] || "",
      created_at: new Date().toISOString(),
    };
    store.properties.unshift(newProp);
    saveDemoStore(store);
    return { ...newProp, message: "Property submitted for review." };
  }

  return null;
}

