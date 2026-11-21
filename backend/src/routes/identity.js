import express from "express";
import { z } from "zod";
import { validate } from "../middlewares/validateMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  assertNinRateLimit,
  hashNin,
  issueIdentityToken,
  logNinLookup,
  lookupNin,
} from "../services/identityProvider.js";

const router = express.Router();

const ninLookupSchema = z.object({
  nin: z.string().regex(/^\d{11}$/, "NIN must be exactly 11 digits"),
});

const handleNinLookup = asyncHandler(async (req, res) => {
  const { nin } = req.body;
  const ninHash = hashNin(nin);
  const ninLast4 = nin.slice(-4);
  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  const deviceId = req.headers["x-device-id"] || null;

  // Enforce daily rate limit BEFORE calling external/mock identity provider
  await assertNinRateLimit({ ip, deviceId, ninHash });

  let result;
  try {
    result = await lookupNin(nin);
  } catch (err) {
    if (err.statusCode === 404) {
      await logNinLookup({ ip, deviceId, ninHash, outcome: "NOT_FOUND" });
    }
    throw err;
  }

  if (result.age < 18) {
    await logNinLookup({ ip, deviceId, ninHash, outcome: "NOT_FOUND" });
    return res.status(400).json({ error: "You must be at least 18 years old to register on Lodale." });
  }

  await logNinLookup({ ip, deviceId, ninHash, outcome: "FOUND" });

  const identityToken = issueIdentityToken({
    fullName: result.fullName,
    ninHash,
    ninLast4,
  });

  res.json({
    fullName: result.fullName,
    identityToken,
  });
});

router.post("/nin-lookup", validate({ body: ninLookupSchema }), handleNinLookup);
router.post("/nin/lookup", validate({ body: ninLookupSchema }), handleNinLookup);

export default router;
