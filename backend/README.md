# Lodale Express Backend (`backend/`)

## Setup & Commands
```bash
cd backend
npm install
cp .env.example .env   # fill in DATABASE_URL, JWT_SECRET, etc.
```

### Database
```bash
npm run db:migrate     # apply pending migrations in backend/src/db/migrations/
npm run db:status      # check applied vs pending migrations
npm run db:verify      # check all FKs, unique emails, roles, and money consistency
npm run db:reset:dev -- --confirm=lodale_dev  # backup via pg_dump + truncate all data tables (dev only)
npm run admin:create   # create/update an admin account (reads ADMIN_EMAIL/ADMIN_PASSWORD or prompts)
```

## Modes and reset

- **Live mode:** Ensure `backend/.env` has `DATABASE_URL`, `JWT_SECRET`, `PAYMENTS_PROVIDER=paystack`, and `PAYSTACK_SECRET_KEY` (never commit `.env`), then run `npm run dev` (or `npm start`). Check `GET /api/health` to confirm `db: "ok"`, `paystack.configured`, and `payments`.
- **Clean database reset (dev only):** Run `npm run db:reset:dev -- --confirm=lodale`. It refuses in `NODE_ENV=production`, backs up the DB with `pg_dump` into `backend/backups/` (gitignored), archives `backend/uploads/`, truncates all public tables except `schema_migrations`, and verifies 0 rows.
- **Create initial admin:** Run `npm run admin:create` (prompts for email and hidden password, or reads `ADMIN_EMAIL` / `ADMIN_PASSWORD` from env).

### Running
```bash
npm run dev            # start API server in watch mode (port 5050, uses DATABASE_URL from .env)
npm start              # start API server
npm run db:setup:it    # create, migrate, and verify empty scratch database "lodale_it" (no demo seed)
npm run dev:it         # start second API instance on port 5051 against "lodale_it" (CORS includes http://localhost:5174)
npm run worker         # start background job worker (advisory-locked)
npm run paystack:test-webhook  # send locally signed charge.success webhook
```

### Tests
```bash
node --test tests/stage1Auth.test.js
node --test tests/stage2ListingsLeases.test.js
node --test tests/stage3Payments.test.js
node --test tests/stage4ManagersAdmin.test.js
```

