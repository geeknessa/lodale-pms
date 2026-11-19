import { getDemoStore, saveDemoStore } from "../../lib/demoStore";

export async function listRecurringServices() {
  return getDemoStore().recurringServices || [];
}

export async function toggleRecurringServicePause(serviceId, paused) {
  const store = getDemoStore();
  store.recurringServices = (store.recurringServices || []).map((svc) =>
    svc.id === serviceId ? { ...svc, paused: Boolean(paused) } : svc
  );
  saveDemoStore(store);
  return { ok: true, id: serviceId, paused: Boolean(paused), updatedAt: new Date().toISOString() };
}
