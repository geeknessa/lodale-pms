import crypto from "node:crypto";
import express from "express";
import { z } from "zod";
import { generateLease, getMyLeases, getLeaseById, updateLeaseStatus } from "../controllers/leaseController.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { generateLeaseSchema, idParamSchema } from "../utils/validationSchemas.js";
import { requireAuth, requirePermission, requireRole, resolveScope } from "../middlewares/authMiddleware.js";
import { pool, withTransaction } from "../db/db.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { generateInvoicesForLease } from "../services/billingService.js";
import { dispatchNotification, resolveNotificationsForEntity } from "../services/notificationDispatcher.js";

const router = express.Router();

router.post(
  "/generate",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("create_leases"),
  validate({ body: generateLeaseSchema }),
  generateLease
);

// Single atomic signing handler (fixes the double-update 400 Already Signed bug)
router.patch(
  "/:id/sign",
  requireAuth,
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const { rows } = await tx.query(`SELECT * FROM leases WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`, [req.params.id]);
      if (rows.length === 0) {
        const err = new Error("Lease not found.");
        err.statusCode = 404;
        throw err;
      }
      const l = rows[0];
      const isTenant = String(l.tenant_id) === String(req.user.id);
      const isLandlordOrMgr = String(l.landlord_id) === String(req.scope?.landlordId);
      if (!isTenant && !isLandlordOrMgr) {
        const err = new Error("Forbidden");
        err.statusCode = 403;
        throw err;
      }
      if (req.user.role === "manager" && !req.scope?.permissions?.sign_leases) {
        const err = new Error("Permission sign_leases required.");
        err.statusCode = 403;
        err.code = "PERMISSION_REQUIRED";
        throw err;
      }

      const uaHash = crypto.createHash("sha256").update(req.headers["user-agent"] || "").digest("hex");
      const ip = req.ip || null;
      const typedName = typeof req.body?.typedName === "string" ? req.body.typedName.trim() : "";

      if (isTenant) {
        if (l.tenant_signed_at) {
          const err = new Error("Already signed by tenant.");
          err.statusCode = 400;
          throw err;
        }
        await tx.query(
          `UPDATE leases SET tenant_signed_at = NOW(), tenant_signed_ip = $1, tenant_user_agent_hash = $2, updated_at = NOW() WHERE id = $3`,
          [ip, uaHash, l.id]
        );
      } else {
        if (l.landlord_signed_at) {
          const err = new Error("Already signed by landlord.");
          err.statusCode = 400;
          throw err;
        }
        await tx.query(
          `UPDATE leases SET landlord_signed_at = NOW(), landlord_signed_ip = $1, landlord_user_agent_hash = $2, updated_at = NOW() WHERE id = $3`,
          [ip, uaHash, l.id]
        );
      }

      const { rows: uRows } = await tx.query(`SELECT first_name, last_name FROM users WHERE id = $1`, [req.user.id]);
      const fallbackName = `${uRows[0]?.first_name || ""} ${uRows[0]?.last_name || ""}`.trim() || req.user.role;
      const recordedSignatureName = typedName || fallbackName;
      try {
        await tx.query("SAVEPOINT sp_lease_sig");
        await tx.query(
          `INSERT INTO lease_signatures (lease_id, user_id, signer_role, typed_name, declaration_accepted, method, ip, user_agent_hash)
           VALUES ($1, $2, $3, $4, TRUE, 'typed_name', $5, $6)`,
          [l.id, req.user.id, isTenant ? "tenant" : "landlord", recordedSignatureName, ip, uaHash]
        );
        await tx.query("RELEASE SAVEPOINT sp_lease_sig");
      } catch {
        await tx.query("ROLLBACK TO SAVEPOINT sp_lease_sig").catch(() => {});
      }

      // Resolve any pending lease/application action notifications for the signing user immediately
      try {
        await tx.query("SAVEPOINT sp_resolve_lease_notif");
        await tx.query(
          `UPDATE notifications
           SET resolved_at = COALESCE(resolved_at, NOW()),
               is_read = TRUE,
               read_at = COALESCE(read_at, NOW())
           WHERE user_id = $1
             AND deleted_at IS NULL
             AND resolved_at IS NULL
             AND (
               (entity_type = 'lease' AND entity_id::text = $2::text)
               OR (reference_type = 'lease' AND reference_id::text = $2::text)
               OR ($3::text IS NOT NULL AND entity_type = 'application' AND entity_id::text = $3::text)
               OR category IN ('documents', 'leases')
             )`,
          [req.user.id, l.id, l.application_id || null]
        );
        await tx.query("RELEASE SAVEPOINT sp_resolve_lease_notif");
      } catch {
        await tx.query("ROLLBACK TO SAVEPOINT sp_resolve_lease_notif").catch(() => {});
      }

      const { rows: afterRows } = await tx.query(`SELECT * FROM leases WHERE id = $1`, [l.id]);
      let updatedLease = afterRows[0];
      let generatedInvoices = [];

      if (updatedLease.tenant_signed_at && updatedLease.landlord_signed_at) {
        const { rows: signedRows } = await tx.query(
          `UPDATE leases SET status = 'fully_signed', updated_at = NOW() WHERE id = $1 RETURNING *`,
          [l.id]
        );
        updatedLease = signedRows[0];
        generatedInvoices = await generateInvoicesForLease(tx, updatedLease);
        await resolveNotificationsForEntity(tx, "lease", l.id);

        await dispatchNotification(
          {
            userId: updatedLease.tenant_id,
            type: "lease_fully_signed",
            eventType: "lease_fully_signed",
            kind: "action",
            category: "finance",
            title: "Lease fully signed — move-in invoice ready",
            body: "Both parties have signed the lease. Please complete your initial payment through Lodale.",
            link: "/dashboard/tenant/receipts",
            referenceType: "lease",
            referenceId: l.id,
            entityType: "lease",
            entityId: l.id,
          },
          tx
        );
        await dispatchNotification(
          {
            userId: updatedLease.landlord_id,
            landlordId: updatedLease.landlord_id,
            type: "lease_fully_signed",
            eventType: "lease_fully_signed",
            kind: "update",
            category: "documents",
            title: "Lease signed by all parties",
            body: "The tenancy agreement is now fully signed and rent invoices have been issued.",
            link: "/dashboard/landlord/documents",
            referenceType: "lease",
            referenceId: l.id,
            entityType: "lease",
            entityId: l.id,
          },
          tx
        );

        const { rows: mgrSignedRows } = await tx.query(
          `SELECT manager_user_id FROM manager_access
           WHERE landlord_id = $1 AND LOWER(status::text) = 'active' AND deleted_at IS NULL AND manager_user_id IS NOT NULL
             AND (property_ids IS NULL OR cardinality(property_ids) = 0 OR $2::uuid = ANY(property_ids))`,
          [updatedLease.landlord_id, updatedLease.property_id]
        ).catch(() => ({ rows: [] }));
        for (const m of mgrSignedRows) {
          await dispatchNotification(
            {
              userId: m.manager_user_id,
              landlordId: updatedLease.landlord_id,
              actorId: req.user.id,
              type: "lease_fully_signed",
              eventType: "lease_fully_signed",
              kind: "update",
              category: "documents",
              title: "Lease signed by all parties",
              body: "The tenancy agreement is now fully signed and rent invoices have been issued.",
              link: "/dashboard/manager/documents",
              referenceType: "lease",
              referenceId: l.id,
              entityType: "lease",
              entityId: l.id,
            },
            tx
          );
        }
      } else {
        const counterUserId = isTenant ? updatedLease.landlord_id : updatedLease.tenant_id;
        await dispatchNotification(
          {
            userId: counterUserId,
            landlordId: isTenant ? updatedLease.landlord_id : null,
            type: "lease_counter_sign_needed",
            eventType: "lease_counter_sign_needed",
            kind: "action",
            category: "documents",
            title: isTenant ? "Tenant signed the lease — your signature needed" : "Landlord signed the lease — your signature needed",
            body: "Review and add your signature to finalize the tenancy agreement.",
            link: isTenant ? "/dashboard/landlord/documents" : "/dashboard/tenant/documents",
            referenceType: "lease",
            referenceId: l.id,
            entityType: "lease",
            entityId: l.id,
          },
          tx
        );
        if (isTenant) {
          const { rows: mgrCounterRows } = await tx.query(
            `SELECT manager_user_id, permissions FROM manager_access
             WHERE landlord_id = $1 AND LOWER(status::text) = 'active' AND deleted_at IS NULL AND manager_user_id IS NOT NULL
               AND (property_ids IS NULL OR cardinality(property_ids) = 0 OR $2::uuid = ANY(property_ids))`,
            [updatedLease.landlord_id, updatedLease.property_id]
          ).catch(() => ({ rows: [] }));
          for (const m of mgrCounterRows) {
            if (!m.permissions?.sign_leases) continue;
            await dispatchNotification(
              {
                userId: m.manager_user_id,
                landlordId: updatedLease.landlord_id,
                type: "lease_counter_sign_needed",
                eventType: "lease_counter_sign_needed",
                kind: "action",
                category: "documents",
                title: "Tenant signed the lease — countersignature needed",
                body: "Review and countersign the tenancy agreement.",
                link: "/dashboard/manager/documents",
                referenceType: "lease",
                referenceId: l.id,
                entityType: "lease",
                entityId: l.id,
              },
              tx
            );
          }
        }
      }

      return { message: "Lease signed successfully", lease: updatedLease, invoices: generatedInvoices };
    });

    res.json(result);
  })
);

// F4: Tenant requests a change to a draft lease
router.post(
  "/:id/request-change",
  requireAuth,
  requireRole("tenant"),
  validate({
    params: idParamSchema,
    body: z.object({
      field: z.string().min(1),
      requestedValue: z.any().optional(),
      reason: z.string().min(2),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(`SELECT * FROM leases WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL`, [req.params.id, req.user.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Lease not found." });
    const l = rows[0];
    if (["fully_signed", "active"].includes(String(l.status).toLowerCase())) {
      return res.status(400).json({ error: "Signed leases cannot be revised directly. Use an addendum." });
    }
    const changeReq = {
      id: crypto.randomUUID(),
      field: req.body.field,
      requestedValue: req.body.requestedValue ?? null,
      reason: req.body.reason,
      requestedBy: req.user.id,
      requestedAt: new Date().toISOString(),
      status: "pending",
    };
    const { rows: updated } = await pool.query(
      `UPDATE leases SET change_requests = COALESCE(change_requests, '[]'::jsonb) || $1::jsonb, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [JSON.stringify([changeReq]), l.id]
    );
    await dispatchNotification({
      userId: l.landlord_id,
      landlordId: l.landlord_id,
      type: "lease_change_requested",
      eventType: "lease_change_requested",
      kind: "action",
      category: "documents",
      title: "Lease change requested by tenant",
      body: `${req.body.field}: ${req.body.reason}`,
      link: "/dashboard/landlord/documents",
      referenceType: "lease",
      referenceId: l.id,
      entityType: "lease",
      entityId: l.id,
    });
    res.status(201).json({ ok: true, changeRequest: changeReq, lease: updated[0] });
  })
);

// F4: Landlord/manager revises a draft lease (creates v2/v3 with diff & resets signatures)
router.post(
  "/:id/revise",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("create_leases"),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(`SELECT * FROM leases WHERE id = $1 AND deleted_at IS NULL`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Lease not found." });
    const l = rows[0];
    if (String(l.landlord_id) !== String(req.scope.landlordId)) return res.status(403).json({ error: "Forbidden" });
    if (["fully_signed", "active"].includes(String(l.status).toLowerCase())) {
      return res.status(400).json({ error: "Signed leases are locked. Use an addendum instead." });
    }

    const nextVersion = Number(l.version || 1) + 1;
    const rawPlan = req.body.payment_plan ? String(req.body.payment_plan).toLowerCase() : l.payment_plan;
    const nextPlan = rawPlan === "bi-annual" ? "bi_annual" : rawPlan;
    const nextAnnualKobo = req.body.annual_rent_kobo !== undefined
      ? Number(req.body.annual_rent_kobo)
      : req.body.rent_amount !== undefined
        ? Math.round(Number(req.body.rent_amount) * 100)
        : Number(l.annual_rent_kobo || l.rent_kobo || 0);
    const nextStart = req.body.start_date || l.start_date;
    const nextEnd = req.body.end_date || l.end_date;
    const nextClauses = req.body.custom_clauses !== undefined ? req.body.custom_clauses : l.custom_clauses;

    const revisionRecord = {
      version: nextVersion,
      revisedBy: req.user.id,
      revisedAt: new Date().toISOString(),
      note: req.body.note || "Lease revised",
      diff: {
        payment_plan: { from: l.payment_plan, to: nextPlan },
        annual_rent_kobo: { from: Number(l.annual_rent_kobo || 0), to: nextAnnualKobo },
      },
    };

    const { rows: updated } = await pool.query(
      `UPDATE leases
       SET version = $1,
           payment_plan = $2,
           annual_rent_kobo = $3,
           rent_kobo = $3,
           rent_amount = $4,
           start_date = $5,
           end_date = $6,
           custom_clauses = $7,
           tenant_signed_at = NULL,
           landlord_signed_at = NULL,
           revisions = COALESCE(revisions, '[]'::jsonb) || $8::jsonb,
           updated_at = NOW()
       WHERE id = $9 RETURNING *`,
      [nextVersion, nextPlan, nextAnnualKobo, nextAnnualKobo / 100, nextStart, nextEnd, nextClauses, JSON.stringify([revisionRecord]), l.id]
    );

    await dispatchNotification({
      userId: l.tenant_id,
      type: "lease_revised",
      eventType: "lease_revised",
      kind: "action",
      category: "documents",
      title: `Lease revised (v${nextVersion})`,
      body: req.body.note || "Your landlord updated the draft lease. Please review and sign.",
      link: "/dashboard/tenant/documents",
      referenceType: "lease",
      referenceId: l.id,
      entityType: "lease",
      entityId: l.id,
    });
    res.json(updated[0]);
  })
);

// F4: Move-in checklist submission
router.post(
  "/:id/move-in-checklist",
  requireAuth,
  resolveScope,
  validate({
    params: idParamSchema,
    body: z.object({
      items: z.array(z.record(z.any())).min(1),
      signed: z.boolean().default(true),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(`SELECT * FROM leases WHERE id = $1 AND deleted_at IS NULL`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Lease not found." });
    const l = rows[0];
    const isParty = String(l.tenant_id) === String(req.user.id) || String(l.landlord_id) === String(req.scope?.landlordId);
    if (!isParty) return res.status(403).json({ error: "Forbidden" });

    const payload = {
      items: req.body.items,
      signed: Boolean(req.body.signed),
      submittedBy: req.user.id,
      submittedAt: new Date().toISOString(),
    };
    const { rows: updated } = await pool.query(
      `UPDATE leases SET move_in_checklist = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [JSON.stringify(payload), l.id]
    );
    res.json({ ok: true, checklist: payload, lease: updated[0] });
  })
);

// F4: Activate tenancy -> marks lease active, unit occupied, generates rent invoice schedule, closes competing applicants
router.post(
  "/:id/activate",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("manage_tenancies"),
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const { rows } = await tx.query(`SELECT * FROM leases WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`, [req.params.id]);
      if (rows.length === 0) {
        const err = new Error("Lease not found.");
        err.statusCode = 404;
        throw err;
      }
      const l = rows[0];
      if (String(l.landlord_id) !== String(req.scope.landlordId)) {
        const err = new Error("Forbidden");
        err.statusCode = 403;
        throw err;
      }
      if (!l.tenant_signed_at || !l.landlord_signed_at) {
        const err = new Error("Both tenant and landlord must sign the lease before it can be activated.");
        err.statusCode = 409;
        err.code = "SIGNATURES_REQUIRED";
        throw err;
      }

      const { rows: updatedRows } = await tx.query(
        `UPDATE leases SET status = 'active', activated_at = COALESCE(activated_at, NOW()), updated_at = NOW() WHERE id = $1 RETURNING *`,
        [l.id]
      );
      const activeLease = updatedRows[0];

      if (activeLease.unit_id) {
        await tx.query(`UPDATE property_units SET status = 'occupied' WHERE id = $1`, [activeLease.unit_id]);
      }
      if (activeLease.application_id) {
        await tx.query(`UPDATE property_applications SET status = 'leased', updated_at = NOW() WHERE id = $1`, [activeLease.application_id]);
      }

      // Ensure rent invoices schedule exists idempotently
      const invoices = await generateInvoicesForLease(tx, activeLease);

      // Close competing open applications on the same unit (or property if unit_id is null)
      const { rows: competing } = await tx.query(
        `UPDATE property_applications
         SET status = 'closed_unit_let',
             rejection_reason = COALESCE(rejection_reason, 'This unit has been let to another applicant.'),
             updated_at = NOW()
         WHERE property_id = $1
           AND ($2::uuid IS NULL OR unit_id = $2::uuid OR unit_id IS NULL)
           AND id <> COALESCE($3::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
           AND tenant_id <> $4
           AND LOWER(status) NOT IN ('rejected', 'withdrawn', 'declined', 'leased', 'closed_unit_let')
         RETURNING id, tenant_id`,
        [activeLease.property_id, activeLease.unit_id || null, activeLease.application_id || null, activeLease.tenant_id]
      );

      for (const comp of competing) {
        await resolveNotificationsForEntity(tx, "application", comp.id);
        await dispatchNotification(
          {
            userId: comp.tenant_id,
            type: "application_closed_unit_let",
            eventType: "application_closed_unit_let",
            kind: "update",
            category: "applications",
            title: "Application closed — unit has been let",
            body: "The unit you applied for has been let to another applicant. You can continue searching on Lodale.",
            link: "/dashboard/tenant/applications",
            entityType: "application",
            entityId: comp.id,
          },
          tx
        );
      }

      await dispatchNotification(
        {
          userId: activeLease.tenant_id,
          type: "tenancy_started",
          eventType: "tenancy_started",
          kind: "update",
          category: "documents",
          title: "Your tenancy is now active",
          body: "Welcome home! Your tenancy agreement is active.",
          link: "/dashboard/tenant/home",
          entityType: "lease",
          entityId: activeLease.id,
        },
        tx
      );

      return { ok: true, lease: activeLease, invoicesCreated: invoices.length, closedCompetingCount: competing.length };
    });

    res.json(result);
  })
);

router.get("/me", requireAuth, resolveScope, getMyLeases);

router.get(
  "/:id",
  requireAuth,
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res, next) => {
    const { rows } = await pool.query(`SELECT tenant_id, landlord_id FROM leases WHERE id = $1 AND deleted_at IS NULL`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Lease not found." });
    const l = rows[0];
    if (req.user.role !== "admin" && String(l.tenant_id) !== String(req.user.id) && String(l.landlord_id) !== String(req.scope?.landlordId)) {
      return res.status(403).json({ error: "Forbidden" });
    }
    return getLeaseById(req, res, next);
  })
);

// Direct update blocked once fully_signed (must use addendum)
router.patch(
  "/:id",
  requireAuth,
  resolveScope,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res, next) => {
    const { rows } = await pool.query(`SELECT status, landlord_id FROM leases WHERE id = $1 AND deleted_at IS NULL`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Lease not found." });
    if (req.user.role !== "admin" && String(rows[0].landlord_id) !== String(req.scope?.landlordId)) {
      return res.status(403).json({ error: "Forbidden" });
    }
    if (["fully_signed", "active"].includes(String(rows[0].status).toLowerCase()) && req.body?.custom_clauses) {
      return res.status(403).json({ error: "A fully signed lease is locked. Add changes via an addendum." });
    }
    return updateLeaseStatus(req, res, next);
  })
);

// Addendum on signed lease
router.post(
  "/:id/addendum",
  requireAuth,
  resolveScope,
  validate({ params: idParamSchema, body: z.object({ text: z.string().min(3) }) }),
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(`SELECT * FROM leases WHERE id = $1 AND deleted_at IS NULL`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: "Lease not found." });
    if (String(rows[0].landlord_id) !== String(req.scope?.landlordId)) return res.status(403).json({ error: "Forbidden" });
    const addendum = { id: crypto.randomUUID(), text: req.body.text, createdBy: req.user.id, createdAt: new Date().toISOString(), tenantSignedAt: null };
    const { rows: updated } = await pool.query(
      `UPDATE leases SET addendums = COALESCE(addendums, '[]'::jsonb) || $1::jsonb, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [JSON.stringify([addendum]), req.params.id]
    );
    res.status(201).json(updated[0]);
  })
);

// Move-out request (tenant)
router.post(
  "/:id/move-out",
  requireAuth,
  requireRole("tenant"),
  validate({ params: idParamSchema, body: z.object({ requestedDate: z.string(), reason: z.string().optional() }) }),
  asyncHandler(async (req, res) => {
    const { rows: lRows } = await pool.query(`SELECT id, landlord_id FROM leases WHERE id = $1 AND tenant_id = $2`, [req.params.id, req.user.id]);
    if (lRows.length === 0) return res.status(404).json({ error: "Lease not found." });
    const { rows } = await pool.query(
      `INSERT INTO move_out_requests (lease_id, tenant_id, requested_date, reason)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.params.id, req.user.id, req.body.requestedDate, req.body.reason || null]
    );
    await dispatchNotification({
      userId: lRows[0].landlord_id,
      landlordId: lRows[0].landlord_id,
      type: "move_out_requested",
      eventType: "move_out_requested",
      kind: "action",
      category: "documents",
      title: "Tenant requested move-out",
      body: `Requested move-out date: ${req.body.requestedDate}. ${req.body.reason || ""}`.trim(),
      link: "/dashboard/landlord/tenants",
      entityType: "lease",
      entityId: lRows[0].id,
    });
    res.status(201).json(rows[0]);
  })
);

// End tenancy: blocks if unpaid invoices exist unless explicitly waived with a reason; records deposit decision & notifies tenant
router.post(
  "/:id/end",
  requireAuth,
  requireRole("landlord", "manager"),
  resolveScope,
  requirePermission("manage_tenancies"),
  validate({
    params: idParamSchema,
    body: z.object({
      endDate: z.string().optional(),
      reason: z.string().optional(),
      waiveUnpaid: z.boolean().default(false),
      waiveReason: z.string().optional(),
      depositDecision: z.enum(["return_full", "deduct_partial", "withhold_full"]).optional(),
      deductionsKobo: z.number().int().nonnegative().optional(),
      depositDeductionKobo: z.number().int().nonnegative().optional(),
      depositNote: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (tx) => {
      const { rows } = await tx.query(`SELECT * FROM leases WHERE id = $1 FOR UPDATE`, [req.params.id]);
      if (rows.length === 0) {
        const err = new Error("Lease not found");
        err.statusCode = 404;
        throw err;
      }
      const l = rows[0];
      if (String(l.landlord_id) !== String(req.scope.landlordId)) {
        const err = new Error("Forbidden");
        err.statusCode = 403;
        throw err;
      }
      if (!l.tenant_signed_at || !l.landlord_signed_at) {
        const err = new Error("Both tenant and landlord must sign the lease before it can be activated.");
        err.statusCode = 409;
        err.code = "SIGNATURES_REQUIRED";
        throw err;
      }

      const { rows: unpaid } = await tx.query(
        `SELECT COUNT(*)::int AS cnt FROM rent_invoices
         WHERE lease_id = $1 AND LOWER(COALESCE(status, '')) NOT IN ('paid', 'void', 'cancelled')`,
        [l.id]
      );
      if ((unpaid[0]?.cnt || 0) > 0) {
        if (!req.body.waiveUnpaid || !req.body.waiveReason || req.body.waiveReason.trim().length < 3) {
          const err = new Error("Cannot end tenancy while unpaid invoices exist. Settle unpaid invoices or waive them with a written reason.");
          err.statusCode = 400;
          err.code = "UNPAID_INVOICES_EXIST";
          throw err;
        }
        await tx.query(
          `UPDATE rent_invoices SET status = 'void', void_reason = $1, updated_at = NOW()
           WHERE lease_id = $2 AND LOWER(COALESCE(status, '')) NOT IN ('paid', 'void', 'cancelled')`,
          [`Waived on move-out: ${req.body.waiveReason.trim()}`, l.id]
        );
      }

      const depositKobo = Number(l.security_deposit_kobo || l.caution_deposit_kobo || 0);
      const rawDed = req.body.depositDeductionKobo ?? req.body.deductionsKobo ?? 0;
      const deductionsKobo = Math.min(depositKobo, Number(rawDed));
      const refundKobo = Math.max(0, depositKobo - deductionsKobo);
      const decision = req.body.depositDecision || (deductionsKobo > 0 ? "deduct_partial" : "return_full");

      await tx.query(
        `UPDATE leases
         SET status = 'ended',
             termination_reason = $1,
             deposit_decision = $2,
             deposit_deduction_kobo = $3,
             deposit_note = $4,
             waive_unpaid_reason = $5,
             updated_at = NOW()
         WHERE id = $6`,
        [
          req.body.reason || req.body.waiveReason || "Ended by landlord",
          decision,
          deductionsKobo,
          req.body.depositNote || null,
          req.body.waiveReason || null,
          l.id,
        ]
      );
      if (l.unit_id) {
        await tx.query(`UPDATE property_units SET status = 'vacant' WHERE id = $1`, [l.unit_id]);
      }

      await dispatchNotification(
        {
          userId: l.tenant_id,
          type: "lease_ended",
          eventType: "lease_ended",
          kind: "update",
          category: "documents",
          title: "Tenancy ended — leave your review",
          body: "Your tenancy has ended. Deposit reconciliation has been recorded and you can now submit a double-blind review.",
          link: "/dashboard/tenant/profile",
          entityType: "lease",
          entityId: l.id,
        },
        tx
      );

      return { status: "ended", depositDecision: decision, depositKobo, deductionsKobo, refundKobo };
    });
    res.json(result);
  })
);

export default router;
