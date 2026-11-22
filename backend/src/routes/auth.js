import express from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { authController } from "../controllers/authController.js";
import { optionalAuth, requireAuth } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { registerSchema, loginSchema } from "../utils/validationSchemas.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  assertNinRateLimit,
  hashNin,
  issueIdentityToken,
  logNinLookup,
  lookupNin,
} from "../services/identityProvider.js";

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "production" ? 15 : 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: { code: "RATE_LIMITED", message: "Too many authentication attempts from this IP. Please try again after 15 minutes.", details: {} },
    code: "RATE_LIMITED",
  },
});

const forgotSchema = z.object({ email: z.string().email() });
const resetSchema = z.object({ token: z.string().min(10), newPassword: z.string().min(6) });
const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8) });
const sendOtpSchema = z.object({ phone: z.string().min(7) });
const verifyOtpSchema = z.object({ phone: z.string().min(7), code: z.string().min(4) });
const toggle2faSchema = z.object({ enabled: z.boolean() });
const enable2faSchema = z.object({ code: z.string().min(6) });
const verify2faSchema = z.object({ challengeToken: z.string().min(10), code: z.string().min(6) });
const verifyEmailSchema = z.object({ token: z.string().min(10) });
const ninLookupSchema = z.object({ nin: z.string().trim().regex(/^\d{11}$/, "NIN must be 11 digits") });

// Canonical Section 6.2 NIN lookup under /auth/identity/nin-lookup
router.post(
  "/identity/nin-lookup",
  authLimiter,
  validate({ body: ninLookupSchema }),
  asyncHandler(async (req, res) => {
    const clean = req.body.nin;
    const ninHash = hashNin(clean);
    const deviceId = req.headers["x-device-id"] || req.body.deviceId || null;

    await assertNinRateLimit({ ip: req.ip, deviceId, ninHash });

    let result;
    try {
      result = await lookupNin(clean);
    } catch (err) {
      if (err.statusCode === 404) {
        await logNinLookup({ ip: req.ip, deviceId, ninHash, outcome: "NOT_FOUND" });
      }
      throw err;
    }

    await logNinLookup({ ip: req.ip, deviceId, ninHash, outcome: "FOUND" });

    if (result.age !== undefined && Number(result.age) < 18) {
      return res.status(403).json({
        error: { code: "FORBIDDEN", message: "You must be at least 18 years old to create a Lodale account.", details: {} },
        code: "UNDER_18",
      });
    }

    const identityToken = issueIdentityToken({
      fullName: result.fullName,
      ninHash,
      ninLast4: clean.slice(-4),
    });

    res.json({ fullName: result.fullName, identityToken });
  })
);

router.post("/register", authLimiter, validate(registerSchema), authController.register);
router.post("/login", authLimiter, validate(loginSchema), authController.login);
router.post("/admin/login", authLimiter, validate(loginSchema), authController.adminLogin);
router.post("/refresh", authController.refresh);
router.post("/logout", optionalAuth, authController.logout);
router.get("/me", requireAuth, authController.getMe);

// 2FA (canonical Section 6.2 + legacy /2fa/toggle)
router.post("/2fa/setup", requireAuth, authController.setup2fa);
router.post("/2fa/enable", requireAuth, validate({ body: enable2faSchema }), authController.enable2fa);
router.post("/2fa/disable", requireAuth, authController.disable2fa);
router.post("/2fa/verify", authLimiter, validate({ body: verify2faSchema }), authController.verify2fa);
router.post("/2fa/toggle", requireAuth, validate({ body: toggle2faSchema }), authController.toggle2fa);

// Email verification
router.post("/email/verify", authLimiter, validate({ body: verifyEmailSchema }), authController.verifyEmail);
router.post("/email/resend", requireAuth, authController.resendEmailVerification);

// Password flows (canonical Section 6.2 + legacy aliases)
router.post("/password/forgot", authLimiter, validate({ body: forgotSchema }), authController.forgotPassword);
router.post("/password/reset", authLimiter, validate({ body: resetSchema }), authController.resetPassword);
router.post("/password/change", requireAuth, validate({ body: changePasswordSchema }), authController.changePassword);
router.post("/forgot-password", authLimiter, validate({ body: forgotSchema }), authController.forgotPassword);
router.post("/reset-password", authLimiter, validate({ body: resetSchema }), authController.resetPassword);

// OTP (canonical Section 6.2 + legacy aliases)
router.post("/otp/send", authLimiter, optionalAuth, validate({ body: sendOtpSchema }), authController.sendOtp);
router.post("/otp/verify", authLimiter, optionalAuth, validate({ body: verifyOtpSchema }), authController.verifyOtp);
router.post("/send-otp", authLimiter, optionalAuth, validate({ body: sendOtpSchema }), authController.sendOtp);
router.post("/verify-otp", authLimiter, optionalAuth, validate({ body: verifyOtpSchema }), authController.verifyOtp);

// Sessions management (Section 6.2)
router.get("/sessions", requireAuth, authController.listSessions);
router.delete("/sessions/:id", requireAuth, authController.revokeSession);

export default router;
