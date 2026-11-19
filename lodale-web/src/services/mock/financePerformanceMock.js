export async function getFinancePerformanceSupplement({ properties = [] } = {}) {
  return {
    isMock: properties.length === 0,
    vacancyLossNote: "Calculated from unoccupied unit rents across the selected period.",
  };
}

export async function sendOverdueReminder({ tenantId, tenantName, invoiceId, bucket }) {
  return {
    ok: true,
    tenantId,
    tenantName,
    invoiceId,
    bucket,
    sentAt: new Date().toISOString(),
  };
}

