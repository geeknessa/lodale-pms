import { getMaskedHealthConfig } from './config/env.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { initDb, pool } from './db/db.js';
import authRoutes from './routes/auth.js';
import identityRoutes from './routes/identity.js';
import verificationRoutes from './routes/verifications.js';
import inviteRoutes from './routes/invites.js';
import propertyRoutes from './routes/properties.js';
import adminRoutes from './routes/admin.js';
import userRoutes from './routes/users.js';
import profileRoutes from './routes/profile.js';
import supportRoutes from './routes/support.js';
import applicationRoutes from './routes/applications.js';
import chatRoutes from './routes/chat.js';
import leaseRoutes from './routes/leases.js';
import rentRoutes from './routes/rent.js';
import maintenanceRoutes from './routes/maintenance.js';
import notificationRoutes from './routes/notifications.js';
import inspectionRoutes from './routes/inspections.js';
import ratingRoutes from './routes/ratingRoutes.js';
import searchRoutes from './routes/searches.js';
import documentRoutes from './routes/documents.js';
import webhookRoutes from './routes/webhooks.js';
import paymentRoutes from './routes/payments.js';
import receiptRoutes from './routes/receipts.js';
import financeRoutes from './routes/finance.js';
import bankRoutes from './routes/banks.js';
import managerRoutes from './routes/managers.js';
import eventRoutes from './routes/events.js';
import adminV2Routes from './routes/adminV2.js';
import adminStage6Routes from './routes/adminStage6.js';
import feeRoutes from './routes/fees.js';
import fileRoutes from './routes/files.js';
import settingsExtensionRoutes from './routes/settingsExtensions.js';
import listingsAndDashboardsRoutes from './routes/listingsAndDashboards.js';
import stage3FlowRoutes from './routes/stage3Flow.js';
import stage4BillingRoutes from './routes/stage4Billing.js';
import stage5OpsRoutes from './routes/stage5Ops.js';
import { runAllJobs } from './worker.js';
import { getNow, setDevClock } from './utils/clock.js';
import { readOutboxMessages } from './services/notificationDispatcher.js';
import { requireAuth, requireRole } from './middlewares/authMiddleware.js';
import { idempotencyMiddleware } from './middlewares/idempotencyMiddleware.js';
import path from 'path';
import fs from 'fs';
import { autoApprovalService } from './services/autoApprovalService.js';
import { errorHandler } from './middlewares/errorMiddleware.js';
import { requestIdMiddleware } from './utils/logger.js';
import { readStoredFile, verifySignedFileToken } from './services/storageService.js';

const app = express();
const PORT = process.env.PORT || 5000;

// Ensure uploads folder exists and serve static uploads
const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use('/uploads', express.static(uploadsDir, {
  setHeaders: (res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
  }
}));

// Security Middlewares
app.disable('x-powered-by');
app.use(requestIdMiddleware);
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));

// Allowed origins for CORS (supports localhost/127.0.0.1 on any port in dev, plus explicit origins)
// MUST be mounted BEFORE rateLimit so 429 responses still carry Access-Control-Allow-Origin headers
const allowedOrigins = (process.env.CORS_ORIGINS || process.env.FRONTEND_ORIGIN || process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:5174,http://localhost:5175,http://localhost:3000')
  .split(',')
  .map(o => o.trim().replace(/\/$/, ''));

const isAllowedOrigin = (origin) => {
  if (!origin) return true; // Allow non-browser, server-to-server, or same-origin requests
  const cleanOrigin = origin.replace(/\/$/, '');
  if (process.env.NODE_ENV !== 'production') return true;
  if (allowedOrigins.includes('*') || allowedOrigins.includes(cleanOrigin)) return true;
  return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0|(10|172\.(1[6-9]|2[0-9]|3[0-1])|192\.168)\.\d+\.\d+)(:\d+)?$/i.test(cleanOrigin);
};

const corsOptions = {
  origin: (origin, callback) => {
    if (isAllowedOrigin(origin)) {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Acting-For', 'X-Device-Id', 'Idempotency-Key', 'X-Request-Id']
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV === 'production' ? 2000 : 20000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this IP, please try again after 15 minutes' }
});
app.use('/api/', apiLimiter);
// Webhooks MUST be mounted before express.json() so raw body HMAC-SHA512 verification works
app.use('/api/webhooks', webhookRoutes);
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Global process exception handlers
process.on('uncaughtException', (err) => {
  console.error('[Server Uncaught Exception]:', err.stack || err.message || err);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('[Server Unhandled Rejection]:', reason);
});

// Initialize Database and Services (listing screening runs synchronously via screeningService.js)
if (process.env.NODE_ENV !== 'test') {
  initDb();
}

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/identity', identityRoutes);
app.use('/api/verifications', verificationRoutes);
app.use('/api/invites', inviteRoutes);
app.use('/api/properties', propertyRoutes);
app.use('/api/admin', adminStage6Routes);
app.use('/api/admin', adminV2Routes);
app.use('/api/admin', adminRoutes);
app.use('/api/users', userRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/support', supportRoutes);
// Canonical Stage 3, 4, 5 routes
app.use('/api', stage3FlowRoutes);
app.use('/api', stage4BillingRoutes);
app.use('/api', stage5OpsRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/leases', leaseRoutes);
app.use('/api/rent', rentRoutes);
app.use('/api/maintenance', maintenanceRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/inspections', inspectionRoutes);
app.use('/api/viewings', inspectionRoutes);
app.use('/api/ratings', ratingRoutes);
app.use('/api/searches', searchRoutes);
app.use('/api/saved-searches', searchRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/receipts', receiptRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/fees', feeRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/events', eventRoutes);
app.use('/api', listingsAndDashboardsRoutes);
app.use('/api', settingsExtensionRoutes);
app.use('/api', managerRoutes);
app.use('/api', bankRoutes);

if (process.env.NODE_ENV !== 'production') {
  app.get('/api/dev/outbox', requireAuth, requireRole('admin'), (req, res) => {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
    const items = readOutboxMessages(limit);
    res.json({ items, total: items.length });
  });

  app.post('/api/dev/clock', (req, res) => {
    try {
      const { now, reset } = req.body || {};
      const updated = reset ? setDevClock(null) : setDevClock(now || null);
      res.json({ ok: true, now: (updated || getNow()).toISOString(), overridden: Boolean(updated) });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  const handleDevTick = async (_req, res, next) => {
    try {
      const result = await runAllJobs();
      res.json({ ok: true, now: getNow().toISOString(), result });
    } catch (err) {
      next(err);
    }
  };
  app.post('/api/dev/worker/tick', handleDevTick);
  app.post('/api/dev/jobs/tick', handleDevTick);
}

app.get('/api/files/signed/:token', (req, res) => {
  const key = verifySignedFileToken(req.params.token);
  if (!key) return res.status(403).json({ error: 'Invalid or expired signed file URL.' });
  const buf = readStoredFile(key);
  if (!buf) return res.status(404).json({ error: 'File not found.' });
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(buf);
});

// Health check endpoint
app.get('/api/health', async (_req, res) => {
  let dbOk = false;
  let migrations = 0;
  try {
    await pool.query('SELECT 1');
    dbOk = true;
    const migRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM schema_migrations').catch(() => ({ rows: [{ cnt: 0 }] }));
    migrations = migRes.rows[0]?.cnt || 0;
  } catch {
    dbOk = false;
  }
  const cfg = getMaskedHealthConfig();
  res.status(dbOk ? 200 : 503).json({
    ok: dbOk,
    status: dbOk ? 'online' : 'degraded',
    db: dbOk,
    database: dbOk ? 'connected' : 'disconnected',
    migrations,
    paystack: cfg.paystack,
    identity: cfg.identity,
    payments: cfg.payments,
    nodeEnv: cfg.nodeEnv,
    version: '1.0.0',
    service: 'Lodale PMS Express Backend',
    timestamp: new Date().toISOString(),
  });
});

// Central Error Handler Middleware
app.use(errorHandler);

if (process.env.NODE_ENV !== 'test') {
  const server = app.listen(PORT, () => {
    console.log(`=================================================`);
    console.log(` Lodale Express Backend running on http://localhost:${PORT}`);
    console.log(` Health check: http://localhost:${PORT}/api/health`);
    console.log(`=================================================`);

    // Run scheduled lifecycle jobs (tenancy start, reminders, expiry, review reveal) on startup & every 60s
    setTimeout(() => {
      runAllJobs().catch((err) => console.warn('[Worker] Initial job tick error:', err.message));
    }, 1000);
    const workerInterval = setInterval(() => {
      runAllJobs().catch((err) => console.warn('[Worker] Periodic job tick error:', err.message));
    }, 60_000);
    if (typeof workerInterval.unref === 'function') workerInterval.unref();
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[Error] Port ${PORT} is already in use by another running instance.`);
      console.error(`Close the existing process on port ${PORT} before starting a new server.`);
      process.exit(1);
    } else {
      throw err;
    }
  });
}

export default app;
