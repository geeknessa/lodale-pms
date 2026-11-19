import { getDemoStore, saveDemoStore } from "../../lib/demoStore";

export async function getFinancePerformanceSupplement({ properties = [] } = {}) {
  return {
    isMock: properties.length === 0,
    vacancyLossNote: "Calculated from unoccupied unit rents across the selected period.",
  };
}

export async function sendOverdueReminder({ tenantId, tenantName, invoiceId, bucket }) {
  const store = getDemoStore();
  store.notifications = [
    {
      id: `notif-${Date.now()}`,
      user_id: tenantId,
      title: "Overdue Rent Reminder",
      message: `Reminder for invoice ${invoiceId} (${bucket || "overdue"}).`,
      type: "rent",
      is_read: false,
      created_at: new Date().toISOString(),
    },
    ...(store.notifications || []),
  ];
  saveDemoStore(store);
  return {
    ok: true,
    tenantId,
    tenantName,
    invoiceId,
    bucket,
    sentAt: new Date().toISOString(),
  };
}
