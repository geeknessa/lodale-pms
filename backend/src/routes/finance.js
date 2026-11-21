import express from "express";
import { pool } from "../db/db.js";
import { requireAuth, requirePermission, requireRole, resolveScope } from "../middlewares/authMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { koboToNaira } from "../utils/money.js";

const router = express.Router();

router.get(
  "/performance",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("view_financials"),
  asyncHandler(async (req, res) => {
    const landlordId = req.scope.landlordId;

    const { rows: invRows } = await pool.query(
      `SELECT ri.*, p.title AS property_title
       FROM rent_invoices ri
       LEFT JOIN properties p ON p.id = ri.property_id
       WHERE ri.landlord_id = $1 AND LOWER(COALESCE(ri.status,'')) <> 'void'`,
      [landlordId]
    );

    const { rows: maintRows } = await pool.query(
      `SELECT COALESCE(SUM(COALESCE(mr.actual_cost_kobo, mr.estimated_cost_kobo, 0)), 0)::bigint AS expenses_kobo
       FROM maintenance_requests mr
       JOIN properties p ON p.id = mr.property_id
       WHERE p.landlord_id = $1`,
      [landlordId]
    );

    const { rows: ledgerRows } = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 'earned' THEN fee_kobo ELSE -fee_kobo END), 0)::bigint AS net_fee_kobo
       FROM platform_fee_ledger
       WHERE landlord_id = $1`,
      [landlordId]
    );

    let expectedKobo = 0;
    let collectedKobo = 0;
    let invoiceFeesKobo = 0;
    const ageing = { d0_7: 0, d8_30: 0, over30: 0 };
    const byProp = new Map();
    const nowMs = Date.now();

    for (const inv of invRows) {
      const amt = Number(inv.amount_kobo || 0);
      const isPaid = String(inv.status || "").toLowerCase() === "paid";
      const paid = Number(inv.paid_amount_kobo || (isPaid ? amt : 0));
      const invFee = isPaid
        ? Number(inv.lodale_fee_kobo || Math.floor((paid * 300 + 5000) / 10000))
        : 0;

      expectedKobo += amt;
      collectedKobo += paid;
      invoiceFeesKobo += invFee;

      const outstanding = Math.max(0, amt - paid);
      if (outstanding > 0 && inv.due_date) {
        const overdueDays = Math.floor((nowMs - new Date(inv.due_date).getTime()) / 86400000);
        if (overdueDays > 30) ageing.over30 += outstanding;
        else if (overdueDays >= 8) ageing.d8_30 += outstanding;
        else if (overdueDays >= 0) ageing.d0_7 += outstanding;
      }

      const pid = inv.property_id || "unknown";
      if (!byProp.has(pid)) {
        byProp.set(pid, {
          propertyId: pid,
          title: inv.property_title || "Property",
          expectedKobo: 0,
          collectedKobo: 0,
          platformFeesKobo: 0,
          netAfterFeesKobo: 0,
        });
      }
      const pEntry = byProp.get(pid);
      pEntry.expectedKobo += amt;
      pEntry.collectedKobo += paid;
      pEntry.platformFeesKobo += invFee;
      pEntry.netAfterFeesKobo += paid - invFee;
    }

    const ledgerFeeKobo = Number(ledgerRows[0]?.net_fee_kobo || 0);
    const platformFeesKobo = ledgerFeeKobo > 0 ? ledgerFeeKobo : invoiceFeesKobo;
    const netAfterFeesKobo = Math.max(0, collectedKobo - platformFeesKobo);
    const expensesKobo = Number(maintRows[0]?.expenses_kobo || 0);
    const netIncomeKobo = netAfterFeesKobo - expensesKobo;
    const collectionRate = expectedKobo > 0 ? Math.round((collectedKobo / expectedKobo) * 100) : 0;

    res.json({
      expectedKobo,
      collectedKobo,
      platformFeesKobo,
      netAfterFeesKobo,
      expensesKobo,
      netIncomeKobo,
      expected: koboToNaira(expectedKobo),
      collected: koboToNaira(collectedKobo),
      platformFees: koboToNaira(platformFeesKobo),
      netAfterFees: koboToNaira(netAfterFeesKobo),
      expenses: koboToNaira(expensesKobo),
      netIncome: koboToNaira(netIncomeKobo),
      collectionRate,
      ageing: {
        days0to7: koboToNaira(ageing.d0_7),
        days8to30: koboToNaira(ageing.d8_30),
        over30: koboToNaira(ageing.over30),
      },
      properties: [...byProp.values()].map((p) => ({
        ...p,
        expected: koboToNaira(p.expectedKobo),
        collected: koboToNaira(p.collectedKobo),
        platformFees: koboToNaira(p.platformFeesKobo),
        netAfterFees: koboToNaira(p.netAfterFeesKobo),
      })),
    });
  })
);

export default router;
