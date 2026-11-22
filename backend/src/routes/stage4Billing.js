import express from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { pool, withTransaction } from "../db/db.js";
import { requireAuth, requirePermission, requireRole, resolveScope } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { idParamSchema } from "../utils/validationSchemas.js";
import { getActiveFeeSettings } from "../services/billingService.js";
import { calculateFee } from "../utils/fees.js";
import { koboToNaira } from "../utils/money.js";
import { createSignedFileToken } from "../services/storageService.js";
import { ensureTenantReceiptPdf, renderOnDemandLandlordReceiptPdf } from "../documents/receiptPdf.js";
import { notify } from "../services/notificationDispatcher.js";
import { recordAuditLog } from "../services/auditService.js";

const router = express.Router();

const publicVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "production" ? 60 : 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Too many verification attempts." } },
});

function hasScopeProperty(req, propertyId) {
  if (req.user.role !== "manager") return true;
  if (!req.scope?.allowedPropertyIds) return true;
  return req.scope.allowedPropertyIds.map(String).includes(String(propertyId));
}

// =========================================================================
// §6.7 CANONICAL INVOICES (/api/invoices)
// =========================================================================

router.get(
  "/invoices",
  requireAuth,
  resolveScope,
  asyncHandler(async (req, res) => {
    const params = [];
    const where = [];
    if (req.user.role === "tenant") {
      params.push(req.user.id);
      where.push(`ri.tenant_id = $${params.length}`);
    } else if (req.user.role === "landlord" || req.user.role === "manager") {
      params.push(req.scope.landlordId);
      where.push(`ri.landlord_id = $${params.length}`);
      if (req.scope.allowedPropertyIds) {
        params.push(req.scope.allowedPropertyIds);
        where.push(`ri.property_id = ANY($${params.length}::uuid[])`);
      }
    }
    if (req.query.status) {
      params.push(String(req.query.status).toLowerCase());
      where.push(`LOWER(COALESCE(ri.status,'')) = $${params.length}`);
    }
    if (req.query.type) {
      params.push(String(req.query.type).toLowerCase());
      where.push(`LOWER(COALESCE(ri.invoice_type,'')) = $${params.length}`);
    }
    if (req.query.from) {
      params.push(String(req.query.from));
      where.push(`ri.due_date >= $${params.length}::date`);
    }
    if (req.query.to) {
      params.push(String(req.query.to));
      where.push(`ri.due_date <= $${params.length}::date`);
    }

    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
    const offset = Math.max(0, Number(req.query.offset || 0));
    params.push(limit, offset);

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const { rows } = await pool.query(
      `SELECT ri.*, p.title AS property_title, pu.unit_name,
              lu.settings_json->'invoice_branding' AS landlord_branding
       FROM rent_invoices ri
       LEFT JOIN properties p ON p.id = ri.property_id
       LEFT JOIN property_units pu ON pu.id = ri.unit_id
       LEFT JOIN users lu ON lu.id = ri.landlord_id
       ${whereSql}
       ORDER BY ri.due_date DESC, ri.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    const sanitized =
      req.user.role === "tenant"
        ? rows.map(({ lodale_fee, lodale_fee_kobo, ...rest }) => rest)
        : rows;

    res.json({ invoices: sanitized, items: sanitized });
  })
);

router.get(
  "/invoices/:id",
  requireAuth,
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT ri.*, p.title AS property_title, pu.unit_name,
              lu.settings_json->'invoice_branding' AS landlord_branding
       FROM rent_invoices ri
       LEFT JOIN properties p ON p.id = ri.property_id
       LEFT JOIN property_units pu ON pu.id = ri.unit_id
       LEFT JOIN users lu ON lu.id = ri.landlord_id
       WHERE ri.id = $1`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Invoice not found." } });
    const inv = rows[0];
    if (req.user.role === "tenant" && String(inv.tenant_id) !== String(req.user.id)) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Invoice not found." } });
    }
    if (
      (req.user.role === "landlord" || req.user.role === "manager") &&
      (String(inv.landlord_id) !== String(req.scope.landlordId) || !hasScopeProperty(req, inv.property_id))
    ) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Invoice not found." } });
    }

    const { rows: lines } = await pool.query(
      `SELECT id, line_type, description, amount_kobo, sort_order FROM invoice_lines WHERE invoice_id = $1 ORDER BY sort_order ASC`,
      [inv.id]
    );

    const safeInv = { ...inv };
    if (req.user.role === "tenant") {
      delete safeInv.lodale_fee;
      delete safeInv.lodale_fee_kobo;
    }
    res.json({ invoice: safeInv, lines });
  })
);

// POST /api/invoices — manual invoice (L, M with generate_invoices)
router.post(
  "/invoices",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("generate_invoices"),
  validate({
    body: z.object({
      tenancyId: z.string().uuid().optional(),
      leaseId: z.string().uuid().optional(),
      propertyId: z.string().uuid().optional(),
      unitId: z.string().uuid().optional().nullable(),
      tenantId: z.string().uuid().optional(),
      dueDate: z.string().min(8),
      notes: z.string().max(1000).optional(),
      lines: z
        .array(
          z.object({
            lineType: z.enum(["rent", "service_charge", "deposit", "late_fee", "other"]),
            description: z.string().min(1).max(300),
            amountKobo: z.number().int().positive(),
          })
        )
        .min(1),
    }),
  }),
  asyncHandler(async (req, res) => {
    const created = await withTransaction(async (tx) => {
      let propertyId = req.body.propertyId || null;
      let unitId = req.body.unitId || null;
      let tenantId = req.body.tenantId || null;
      let leaseId = req.body.leaseId || null;
      let tenancyId = req.body.tenancyId || null;

      if (tenancyId) {
        const { rows } = await tx.query(`SELECT * FROM tenancies WHERE id = $1 AND landlord_id = $2`, [
          tenancyId,
          req.scope.landlordId,
        ]);
        if (rows.length === 0) {
          const err = new Error("Tenancy not found.");
          err.statusCode = 404;
          err.code = "NOT_FOUND";
          throw err;
        }
        propertyId = propertyId || rows[0].property_id || rows[0].listing_id;
        unitId = unitId || rows[0].unit_id;
        tenantId = tenantId || rows[0].tenant_id;
      } else if (leaseId) {
        const { rows } = await tx.query(`SELECT * FROM leases WHERE id = $1 AND landlord_id = $2`, [
          leaseId,
          req.scope.landlordId,
        ]);
        if (rows.length === 0) {
          const err = new Error("Lease not found.");
          err.statusCode = 404;
          err.code = "NOT_FOUND";
          throw err;
        }
        propertyId = propertyId || rows[0].property_id;
        unitId = unitId || rows[0].unit_id;
        tenantId = tenantId || rows[0].tenant_id;
        tenancyId = tenancyId || rows[0].tenancy_id;
      }

      if (!propertyId || !tenantId) {
        const err = new Error("propertyId and tenantId (or tenancyId/leaseId) are required.");
        err.statusCode = 400;
        err.code = "VALIDATION_ERROR";
        throw err;
      }
      if (!hasScopeProperty(req, propertyId)) {
        const err = new Error("Property outside manager scope.");
        err.statusCode = 403;
        err.code = "FORBIDDEN";
        throw err;
      }

      const feeSettings = await getActiveFeeSettings(tx);
      const calc = calculateFee({
        lines: req.body.lines,
        bps: feeSettings.platform_fee_bps,
        lineTypes: feeSettings.fee_line_types,
      });

      const invNum = `INV-MAN-${new Date().getUTCFullYear()}-${Date.now().toString().slice(-6)}`;
      const { rows } = await tx.query(
        `INSERT INTO rent_invoices (
           id, invoice_number, lease_id, tenancy_id, property_id, unit_id, tenant_id, landlord_id,
           invoice_type, subtotal_kobo, lodale_fee_kobo, amount_kobo, paid_amount_kobo,
           amount, subtotal, lodale_fee, grand_total, due_date, issue_date, status, items, notes, updated_at
         )
         VALUES (
           gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7,
           'manual', $8, $9, $8, 0,
           $10, $10, $11, $10, $12, CURRENT_DATE, 'sent', $13::jsonb, $14, NOW()
         )
         RETURNING *`,
        [
          invNum,
          leaseId,
          tenancyId,
          propertyId,
          unitId,
          tenantId,
          req.scope.landlordId,
          calc.totalKobo,
          calc.feeKobo,
          koboToNaira(calc.totalKobo),
          koboToNaira(calc.feeKobo),
          req.body.dueDate,
          JSON.stringify(req.body.lines.map((l) => ({ ...l, type: l.lineType, amount: koboToNaira(l.amountKobo) }))),
          req.body.notes || null,
        ]
      );
      const inv = rows[0];
      for (let i = 0; i < req.body.lines.length; i++) {
        const l = req.body.lines[i];
        await tx.query(
          `INSERT INTO invoice_lines (id, invoice_id, type, line_type, description, amount_kobo, payee, sort_order, created_at)
           VALUES (gen_random_uuid(), $1, $2, $2, $3, $4, 'landlord', $5, NOW())`,
          [inv.id, l.lineType, l.description, l.amountKobo, i]
        );
      }

      await notify(
        "invoice_issued",
        {
          recipients: [tenantId],
          actorId: req.user.id,
          landlordId: req.scope.landlordId,
          entityType: "invoice",
          entityId: inv.id,
          vars: { invoiceNumber: invNum, amount: `NGN ${koboToNaira(calc.totalKobo).toLocaleString("en-NG")}` },
        },
        tx
      );
      return { invoice: inv, lines: req.body.lines };
    });

    res.status(201).json(created);
  })
);

// POST /api/invoices/:id/void — LANDLORD ONLY (§7.4 & §7.7)
router.post(
  "/invoices/:id/void",
  requireAuth,
  requireRole("landlord"),
  validate({ params: idParamSchema, body: z.object({ reason: z.string().min(3).max(500) }) }),
  asyncHandler(async (req, res) => {
    const updated = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `SELECT * FROM rent_invoices WHERE id = $1 AND landlord_id = $2 FOR UPDATE`,
        [req.params.id, req.user.id]
      );
      if (rows.length === 0) {
        const err = new Error("Invoice not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const inv = rows[0];
      if (String(inv.status).toLowerCase() === "paid") {
        const err = new Error("A paid invoice cannot be voided. Request an admin refund instead.");
        err.statusCode = 409;
        err.code = "INVOICE_ALREADY_PAID";
        throw err;
      }
      const { rows: upd } = await tx.query(
        `UPDATE rent_invoices SET status = 'void', void_reason = $1, voided_at = NOW(), updated_at = NOW() WHERE id = $2 RETURNING *`,
        [req.body.reason, inv.id]
      );
      await recordAuditLog(tx, {
        actorId: req.user.id,
        actorType: "user",
        action: "invoice.voided",
        targetType: "invoice",
        targetId: inv.id,
        reason: req.body.reason,
        req,
      });
      await notify(
        "invoice_voided",
        {
          recipients: [inv.tenant_id],
          actorId: req.user.id,
          landlordId: inv.landlord_id,
          entityType: "invoice",
          entityId: inv.id,
          vars: { invoiceNumber: inv.invoice_number || inv.id },
        },
        tx
      );
      return upd[0];
    });
    res.json({ invoice: updated });
  })
);

// POST /api/invoices/:id/dispute — Tenant disputes an invoice
router.post(
  "/invoices/:id/dispute",
  requireAuth,
  requireRole("tenant"),
  validate({ params: idParamSchema, body: z.object({ reason: z.string().min(3).max(1000) }) }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        `SELECT * FROM rent_invoices WHERE id = $1 AND tenant_id = $2 FOR UPDATE`,
        [req.params.id, req.user.id]
      );
      if (rows.length === 0) {
        const err = new Error("Invoice not found.");
        err.statusCode = 404;
        err.code = "NOT_FOUND";
        throw err;
      }
      const inv = rows[0];
      const { rows: dRows } = await tx.query(
        `INSERT INTO disputes (invoice_id, raised_by, reason, status) VALUES ($1, $2, $3, 'open') RETURNING *`,
        [inv.id, req.user.id, req.body.reason]
      );
      const { rows: upd } = await tx.query(
        `UPDATE rent_invoices SET dispute_status = 'open', dispute_reason = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
        [req.body.reason, inv.id]
      );
      await notify(
        "invoice_disputed",
        {
          recipients: [inv.landlord_id],
          actorId: req.user.id,
          landlordId: inv.landlord_id,
          entityType: "invoice",
          entityId: inv.id,
          vars: { actor: req.user.name || "Tenant", invoiceNumber: inv.invoice_number || inv.id },
        },
        tx
      );
      return { invoice: upd[0], dispute: dRows[0] };
    });
    res.status(201).json(result);
  })
);

// POST /api/invoices/:id/remind — L, M (generate_invoices)
router.post(
  "/invoices/:id/remind",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("generate_invoices"),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT * FROM rent_invoices WHERE id = $1 AND landlord_id = $2`,
      [req.params.id, req.scope.landlordId]
    );
    if (rows.length === 0 || !hasScopeProperty(req, rows[0].property_id)) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Invoice not found." } });
    }
    const inv = rows[0];
    if (["paid", "void"].includes(String(inv.status).toLowerCase())) {
      return res.status(409).json({ error: { code: "INVALID_STATE", message: "Cannot remind a paid or void invoice." } });
    }
    await pool.query(
      `INSERT INTO reminder_logs (id, invoice_id, offset_days, reminder_stage, channel)
       VALUES (gen_random_uuid(), $1, 0, $2, 'in_app')`,
      [inv.id, `manual_${Date.now()}`]
    );
    await notify(
      "invoice_due_today",
      {
        recipients: [inv.tenant_id],
        actorId: req.user.id,
        landlordId: inv.landlord_id,
        entityType: "invoice",
        entityId: inv.id,
        vars: { invoiceNumber: inv.invoice_number || inv.id },
      },
      pool
    );
    res.json({ ok: true, invoiceId: inv.id, remindedAt: new Date().toISOString() });
  })
);

// =========================================================================
// §6.7 PAYMENTS LIST, RECEIPT PDF, PUBLIC VERIFY & FINANCE CSV EXPORT
// =========================================================================

// GET /api/payments — scoped history (tenant view strips fee columns!)
router.get(
  "/payments",
  requireAuth,
  resolveScope,
  asyncHandler(async (req, res) => {
    if (req.user.role === "tenant") {
      const { rows } = await pool.query(
        `SELECT id, reference, invoice_ids, amount_kobo, channel, provider, status,
                failure_reason, initiated_at, verified_at, created_at
         FROM payment_transactions
         WHERE tenant_id = $1
         ORDER BY created_at DESC LIMIT 100`,
        [req.user.id]
      );
      return res.json({ payments: rows, items: rows });
    }
    if (req.user.role === "admin") {
      const { rows } = await pool.query(
        `SELECT * FROM payment_transactions ORDER BY created_at DESC LIMIT 200`
      );
      return res.json({ payments: rows, items: rows });
    }
    const { rows } = await pool.query(
      `SELECT * FROM payment_transactions WHERE landlord_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [req.scope.landlordId]
    );
    res.json({ payments: rows, items: rows });
  })
);

// GET /api/receipts/:id/pdf — Tenant gets cached tenant PDF (zero fee); Landlord/Manager/Admin gets on-demand landlord copy (with gross/fee/net)
router.get(
  "/receipts/:id/pdf",
  requireAuth,
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT r.*, ri.property_id
       FROM receipts r
       LEFT JOIN rent_invoices ri ON ri.id = r.invoice_id
       WHERE r.id = $1 LIMIT 1`,
      [req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Receipt not found." } });
    const r = rows[0];

    const isTenant = req.user.role === "tenant" && String(r.tenant_id) === String(req.user.id);
    const isLandlordSide =
      (req.user.role === "landlord" || req.user.role === "manager") &&
      String(r.landlord_id) === String(req.scope?.landlordId) &&
      hasScopeProperty(req, r.property_id);
    const isAdmin = req.user.role === "admin";

    if (!isTenant && !isLandlordSide && !isAdmin) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Receipt not found." } });
    }

    if (isTenant) {
      const rendered = await ensureTenantReceiptPdf(pool, r.id);
      const token = createSignedFileToken(rendered.file.storage_key, 300, { userId: req.user.id, fileId: rendered.file.id });
      return res.json({
        signedUrl: `/api/files/signed/${token}`,
        expiresInSeconds: 300,
        viewRole: "tenant",
        sha256: rendered.sha256,
        fileName: rendered.file.original_name,
      });
    }

    // Ensure stored tenant copy exists too, then render separate on-demand landlord copy
    await ensureTenantReceiptPdf(pool, r.id);
    const landlordCopy = await renderOnDemandLandlordReceiptPdf(pool, r.id);
    const token = createSignedFileToken(landlordCopy.storageKey, 300, { userId: req.user.id });
    res.json({
      signedUrl: `/api/files/signed/${token}`,
      expiresInSeconds: 300,
      viewRole: "landlord",
      sha256: landlordCopy.sha256,
      fileName: landlordCopy.fileName,
    });
  })
);

// GET /api/verify/receipt/:code — canonical public receipt verify (ZERO PII!)
router.get(
  "/verify/receipt/:code",
  publicVerifyLimiter,
  asyncHandler(async (req, res) => {
    const code = String(req.params.code || "").trim().toUpperCase();
    const { rows } = await pool.query(
      `SELECT r.receipt_number, r.verification_code, r.amount_kobo, r.paid_at, p.title AS property_name
       FROM receipts r
       LEFT JOIN rent_invoices ri ON ri.id = r.invoice_id
       LEFT JOIN properties p ON p.id = ri.property_id
       WHERE UPPER(r.verification_code) = $1
       LIMIT 1`,
      [code]
    );
    if (rows.length === 0) {
      return res.status(404).json({ valid: false, found: false });
    }
    const r = rows[0];
    res.json({
      valid: true,
      found: true,
      receiptNumber: r.receipt_number,
      amountKobo: Number(r.amount_kobo),
      amount: koboToNaira(r.amount_kobo),
      date: r.paid_at,
      propertyName: r.property_name || "Lodale Verified Property",
    });
  })
);

// GET /api/finance/export — CSV export (Landlord only, audited!)
router.get(
  "/finance/export",
  requireAuth,
  requireRole("landlord"),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT pt.reference, pt.status, pt.amount_kobo, pt.platform_fee_kobo, pt.landlord_net_kobo,
              pt.channel, pt.verified_at, pt.created_at, r.receipt_number
       FROM payment_transactions pt
       LEFT JOIN receipts r ON r.transaction_id = pt.id
       WHERE pt.landlord_id = $1
       ORDER BY pt.created_at DESC`,
      [req.user.id]
    );

    await recordAuditLog(pool, {
      actorId: req.user.id,
      actorType: "user",
      action: "finance.export_csv",
      targetType: "landlord",
      targetId: req.user.id,
      metadata: { rowCount: rows.length },
      req,
    });

    const header = "reference,receipt_number,status,gross_kobo,platform_fee_kobo,landlord_net_kobo,channel,paid_at";
    const escapeCsv = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csvLines = [
      header,
      ...rows.map((r) =>
        [
          r.reference,
          r.receipt_number || "",
          r.status,
          r.amount_kobo,
          r.platform_fee_kobo,
          r.landlord_net_kobo,
          r.channel,
          r.verified_at ? new Date(r.verified_at).toISOString() : "",
        ]
          .map(escapeCsv)
          .join(",")
      ),
    ];

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="lodale-finance-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csvLines.join("\n"));
  })
);

export default router;
