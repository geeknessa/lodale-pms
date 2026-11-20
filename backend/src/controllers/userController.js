import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { UserModel } from '../models/userModel.js';
import { pool } from '../db/db.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { invalidateUserStatusCache } from '../middlewares/authMiddleware.js';
import { dispatchNotification } from '../services/notificationDispatcher.js';

const emailVerificationCodes = new Map();

export const userController = {
  getMe: asyncHandler(async (req, res) => {
    const user = await UserModel.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(user);
  }),

  updateMe: asyncHandler(async (req, res) => {
    const { first_name, last_name, phone_number, avatar_url } = req.body;
    const updatedUser = await UserModel.updateProfile(req.user.id, {
      first_name,
      last_name,
      phone_number,
      avatar_url
    });

    if (!updatedUser) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(updatedUser);
  }),

  getLandlordTenants: asyncHandler(async (req, res) => {
    const role = req.user.role || req.user.primary_role;
    if (role !== 'landlord' && role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: Only landlords can view tenants list' });
    }
    const landlordId = req.user.id;

    // 1. Fetch leases for landlord properties
    const leasesRes = await pool.query(
      `SELECT l.id as lease_id, l.status as lease_status, l.tenant_signed_at, l.landlord_signed_at,
              l.rent_amount, l.rent_period, l.start_date, l.end_date,
              p.id as property_id, p.title as property_title, p.address_line1 as property_address,
              u.id as tenant_id, u.first_name, u.last_name, u.email as tenant_email, u.phone_number as tenant_phone, u.avatar_url,
              tp.emergency_contact_name as emergency_contact, tp.guarantor_phone, tp.occupation, tp.employment_status, tp.guarantor_name
       FROM leases l
       JOIN properties p ON l.property_id = p.id
       JOIN users u ON l.tenant_id = u.id
       LEFT JOIN tenant_profiles tp ON u.id = tp.user_id
       WHERE l.landlord_id = $1
       ORDER BY l.created_at DESC`,
      [landlordId]
    );

    // 2. Fetch applications for landlord properties
    const appsRes = await pool.query(
      `SELECT a.id as application_id, a.status as application_status, a.created_at,
              p.id as property_id, p.title as property_title, p.rent_amount, p.rent_period, p.address_line1 as property_address,
              u.id as tenant_id, u.first_name, u.last_name, u.email as tenant_email, u.phone_number as tenant_phone, u.avatar_url,
              tp.emergency_contact_name as emergency_contact, tp.guarantor_phone, tp.occupation, tp.employment_status, tp.guarantor_name
       FROM property_applications a
       JOIN properties p ON a.property_id = p.id
       JOIN users u ON a.tenant_id = u.id
       LEFT JOIN tenant_profiles tp ON u.id = tp.user_id
       WHERE p.landlord_id = $1
       ORDER BY a.created_at DESC`,
      [landlordId]
    );

    const tenants = [];
    const seenTenantKeys = new Set();

    // Map leases
    leasesRes.rows.forEach(l => {
      const isSigned = !!l.tenant_signed_at || l.lease_status === 'signed' || l.lease_status === 'active';
      const isActive = l.lease_status === 'active';
      const isPending = !isActive;

      let status = 'past';
      if (isActive) status = 'active';
      else if (isPending) status = 'pending';

      let badgeLabel = 'Active Tenant';
      if (!isActive) {
        if (!isSigned) badgeLabel = 'Pending Signature';
        else badgeLabel = 'Pending Sign & Pay';
      }

      const key = String(l.tenant_id || l.tenant_email).toLowerCase();
      seenTenantKeys.add(key);

      tenants.push({
        id: l.tenant_id || l.lease_id,
        leaseId: l.lease_id,
        tenantId: l.tenant_id,
        name: `${l.first_name || ''} ${l.last_name || ''}`.trim() || 'Tenant',
        firstName: l.first_name,
        lastName: l.last_name,
        email: l.tenant_email || '',
        phone: l.tenant_phone || '',
        avatar: l.avatar_url || '',
        propertyId: l.property_id,
        propertyTitle: l.property_title || 'Leased Property',
        currentAddress: l.property_address || l.property_title || '',
        status: status,
        leaseStatus: badgeLabel,
        rentAmount: l.rent_amount,
        rentPeriod: l.rent_period || 'monthly',
        startDate: l.start_date,
        endDate: l.end_date,
        emergencyContact: l.emergency_contact || l.guarantor_phone || '',
        occupation: l.occupation || l.employment_status || '',
        guarantorName: l.guarantor_name || '',
        guarantorPhone: l.guarantor_phone || '',
        dueDate: l.start_date ? new Date(l.start_date).toLocaleDateString("en-US", { day: 'numeric', month: 'short' }) : "1st of month",
        paymentStatus: isActive ? "Paid" : "Unpaid"
      });
    });

    // Map applications - ONLY include if a lease agreement has been generated/sent or fully leased!
    appsRes.rows.forEach(a => {
      const key = String(a.tenant_id || a.tenant_email).toLowerCase();
      if (!seenTenantKeys.has(key)) {
        const s = (a.application_status || '').toLowerCase();
        const isFullyLeased = s === 'leased' || s === 'active';
        const isLeaseSent = s === 'approved' || s === 'lease_generated' || s === 'pending_tenant' || s === 'signed';

        // Strictly skip raw applicants who have not been sent a lease agreement yet
        if (!isFullyLeased && !isLeaseSent) return;

        seenTenantKeys.add(key);

        let status = isFullyLeased ? 'active' : 'pending';
        let badgeLabel = isFullyLeased ? 'Active Tenant' : 'Pending Sign & Pay';

        tenants.push({
          id: a.tenant_id || a.application_id,
          tenantId: a.tenant_id,
          name: `${a.first_name || ''} ${a.last_name || ''}`.trim() || 'Tenant',
          firstName: a.first_name,
          lastName: a.last_name,
          email: a.tenant_email || '',
          phone: a.tenant_phone || '',
          avatar: a.avatar_url || '',
          propertyId: a.property_id,
          propertyTitle: a.property_title || 'Leased Property',
          currentAddress: a.property_address || a.property_title || '',
          status: status,
          leaseStatus: badgeLabel,
          rentAmount: a.rent_amount || 0,
          rentPeriod: a.rent_period || 'monthly',
          emergencyContact: a.emergency_contact || a.guarantor_phone || '',
          occupation: a.occupation || a.employment_status || '',
          guarantorName: a.guarantor_name || '',
          guarantorPhone: a.guarantor_phone || '',
          dueDate: "1st of month",
          paymentStatus: isFullyLeased ? "Paid" : "Unpaid"
        });
      }
    });

    res.json({ success: true, tenants });
  }),

  deactivateMyAccount: asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { reason } = req.body;

    // Check if user has active leases as tenant
    const activeLease = await pool.query(
      `SELECT id FROM leases WHERE tenant_id = $1 AND status::text IN ('active', 'leased', 'signed') LIMIT 1`,
      [userId]
    );
    if (activeLease.rows.length > 0) {
      return res.status(400).json({
        error: "Account closure blocked: You currently hold an active tenancy lease. You cannot delete or deactivate your account while a lease is active."
      });
    }

    // Check if user has pending applications as tenant
    const pendingApp = await pool.query(
      `SELECT id FROM property_applications WHERE tenant_id = $1 AND status::text IN ('pending', 'under_review', 'lease_generated') LIMIT 1`,
      [userId]
    );
    if (pendingApp.rows.length > 0) {
      return res.status(400).json({
        error: "Account closure blocked: You have pending property applications. Please withdraw your applications before closing your account."
      });
    }

    // Check if user is landlord with active occupied properties
    const occupiedProp = await pool.query(
      `SELECT id FROM properties WHERE landlord_id = $1 AND is_occupied = TRUE LIMIT 1`,
      [userId]
    );
    if (occupiedProp.rows.length > 0) {
      return res.status(400).json({
        error: "Account closure blocked: You have properties with active tenants. You cannot deactivate your account while tenants occupy your property."
      });
    }

    const softDeleted = await UserModel.softDeleteUser(userId, reason || 'Self-service account deletion request');
    if (!softDeleted) {
      return res.status(404).json({ error: 'User account not found' });
    }

    invalidateUserStatusCache(userId);

    res.json({
      success: true,
      message: 'Your account has been deactivated/closed. If you ever wish to restore your account, contact Admin.',
      user: softDeleted
    });
  }),

  payRestorationFee: asyncHandler(async (req, res) => {
    return res.status(400).json({
      error: 'Online payment gateway is not integrated yet. Please contact admin to confirm payment and restore your account.'
    });
  }),

  changePassword: asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Both current and new passwords are required.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }

    const userWithHash = await pool.query('SELECT password_hash FROM users WHERE id = $1', [userId]);
    const hash = userWithHash.rows[0]?.password_hash;
    if (!hash) {
      return res.status(404).json({ error: 'User account not found.' });
    }

    const isMatch = await bcrypt.compare(currentPassword, hash);
    if (!isMatch) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    const newHash = await bcrypt.hash(newPassword, 12);
    await UserModel.updatePassword(userId, newHash);

    res.json({ success: true, message: 'Password updated successfully!' });
  }),

  requestEmailChange: asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { newEmail } = req.body;
    if (!newEmail || !newEmail.includes('@')) {
      return res.status(400).json({ error: 'Please provide a valid new email address.' });
    }

    const existing = await UserModel.findByEmail(newEmail);
    if (existing && existing.id !== userId) {
      return res.status(400).json({ error: 'An account with this email address already exists.' });
    }

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    emailVerificationCodes.set(userId, { newEmail: newEmail.toLowerCase(), code, expiresAt: Date.now() + 10 * 60 * 1000 });

    await dispatchNotification({
      userId,
      email: newEmail.toLowerCase(),
      channels: ['email'],
      type: 'email_change',
      title: 'Verify your new Lodale email',
      body: `Your email verification code is ${code}. It expires in 10 minutes.`,
      metadata: { code },
    });

    res.json({
      success: true,
      message: `Verification code sent to ${newEmail}`
    });
  }),

  verifyEmailChange: asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { newEmail, code } = req.body;

    const record = emailVerificationCodes.get(userId);
    if (!record || record.expiresAt < Date.now()) {
      return res.status(400).json({ error: 'Verification code has expired or was not requested. Please request a new code.' });
    }

    if (record.code !== String(code).trim() || record.newEmail !== String(newEmail).trim().toLowerCase()) {
      return res.status(400).json({ error: 'Invalid verification code.' });
    }

    const updatedUser = await UserModel.updateEmail(userId, record.newEmail);
    emailVerificationCodes.delete(userId);

    res.json({
      success: true,
      message: 'Email address updated successfully!',
      user: updatedUser
    });
  }),

  inviteTenant: asyncHandler(async (req, res) => {
    const role = req.user.role || req.user.primary_role;
    if (!['landlord', 'manager', 'admin'].includes(role)) {
      return res.status(403).json({ error: 'Only landlords or authorized managers can invite tenants.' });
    }

    const { firstName, lastName, email, propertyId = null, unitId = null } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required.' });

    const cleanEmail = email.trim().toLowerCase();
    const existingUser = await UserModel.findByEmail(cleanEmail);
    if (existingUser) {
      return res.status(409).json({ error: 'User already exists.' });
    }

    const rawInviteToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawInviteToken).digest('hex');

    await pool.query(
      `INSERT INTO invite_tokens (token_hash, role, email, inviter_id, property_id, unit_id, metadata)
       VALUES ($1, 'tenant', $2, $3, $4, $5, $6)`,
      [tokenHash, cleanEmail, req.user.id, propertyId, unitId, JSON.stringify({ firstName: firstName || '', lastName: lastName || '' })]
    );

    await dispatchNotification({
      email: cleanEmail,
      channels: ['email'],
      type: 'tenant_invite',
      title: 'You have been invited to Lodale',
      body: `Accept your tenancy invitation using this single-use link: /invite/${rawInviteToken}`,
      link: `/invite/${rawInviteToken}`,
      metadata: { inviteToken: rawInviteToken, firstName, lastName },
    });

    res.status(201).json({
      success: true,
      message: 'Tenant invitation sent via email.',
    });
  })
};
