import express from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { authController } from "../controllers/authController.js";
import { optionalAuth, requireAuth } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import { registerSchema, loginSchema } from "../utils/validationSchemas.js";

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "production" ? 15 : 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many authentication attempts from this IP. Please try again after 15 minutes." },
});

const forgotSchema = z.object({ email: z.string().email() });
const resetSchema = z.object({ token: z.string().min(10), newPassword: z.string().min(6) });
const sendOtpSchema = z.object({ phone: z.string().min(7) });
const verifyOtpSchema = z.object({ phone: z.string().min(7), code: z.string().min(4) });
const toggle2faSchema = z.object({ enabled: z.boolean() });

router.post("/register", authLimiter, validate(registerSchema), authController.register);
router.post("/login", authLimiter, validate(loginSchema), authController.login);
router.post("/refresh", authController.refresh);
router.post("/logout", optionalAuth, authController.logout);
router.post("/forgot-password", authLimiter, validate({ body: forgotSchema }), authController.forgotPassword);
router.post("/reset-password", authLimiter, validate({ body: resetSchema }), authController.resetPassword);
router.post("/send-otp", authLimiter, optionalAuth, validate({ body: sendOtpSchema }), authController.sendOtp);
router.post("/verify-otp", authLimiter, optionalAuth, validate({ body: verifyOtpSchema }), authController.verifyOtp);
router.post("/2fa/toggle", requireAuth, validate({ body: toggle2faSchema }), authController.toggle2fa);
router.get("/me", requireAuth, authController.getMe);

export default router;
