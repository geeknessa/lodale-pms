const INITIAL_SERVICES = [
  { id: "rec-1", title: "Generator Servicing (100kVA)", category: "generator", property: "Oakridge Apartments", nextDue: "2026-12-01", cadence: "Monthly", paused: false },
  { id: "rec-2", title: "Borehole & Water Treatment", category: "borehole", property: "Wuse II Flats", nextDue: "2026-12-10", cadence: "Quarterly", paused: false },
  { id: "rec-3", title: "Prepaid Meter Audit", category: "electrical", property: "Lekki Studio Annex", nextDue: "2026-12-15", cadence: "Monthly", paused: true },
];

export async function listRecurringServices() {
  return INITIAL_SERVICES;
}

export async function toggleRecurringServicePause(serviceId, paused) {
  return { ok: true, id: serviceId, paused: Boolean(paused), updatedAt: new Date().toISOString() };
}

