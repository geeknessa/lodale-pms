# Lodale Express Backend (`backend/`)

Production-grade Express + PostgreSQL API and background worker for Lodale (Nigerian residential rental platform).

## Setup
```bash
cd backend
npm install
cp .env.example .env   # fill in DATABASE_URL, JWT_SECRET, PAYSTACK_SECRET_KEY, etc. (never commit .env)
```

## Database Commands
```bash
npm --prefix backend run db:migrate                          # apply pending SQL migrations in backend/src/db/migrations/
npm --prefix backend run db:status                           # show applied vs pending migrations & checksum verification
npm --prefix backend run db:verify                           # verify all FKs, orphans, roles, emails, money & fee ledger
npm --prefix backend run db:setup:it                         # rebuild empty isolated scratch DB "lodale_it" from zero
npm --prefix backend run db:migrate:it                       # apply pending migrations to "lodale_it"
npm --prefix backend run db:verify:it                        # verify integrity on "lodale_it"
npm --prefix backend run db:reset:dev -- --confirm=lodale_dev  # backup + truncate dev data tables (never production)
npm --prefix backend run storage:purge                       # backup & purge local dev uploads folder
npm --prefix backend run admin:create                        # create/update a senior admin (no NIN; hidden password prompt)
```

## Running API & Worker
```bash
npm --prefix backend run dev       # API in watch mode against DATABASE_URL (default port 5000)
npm --prefix backend start         # API in standard mode
npm --prefix backend run dev:it    # API on port 5051 against isolated "lodale_it" (for QA/Playwright)
npm --prefix backend run worker    # advisory-locked background jobs worker (use --once for single tick)
npm --prefix backend run paystack:test-webhook -- <REF> <AMOUNT_KOBO>  # send locally HMAC-signed charge.success webhook
```

## Automated Tests (Run Exclusively on `lodale_it`)
```bash
npm --prefix backend test          # run the entire backend test suite sequentially on lodale_it
npm --prefix backend run qa:contract  # validate live responses against docs/backend-contract/openapi.yaml
```

## Documentation
- Technical Spec: `docs/Lodale_Backend_and_Database_Specification.md`
- OpenAPI 3.1 Contract: `docs/backend-contract/openapi.yaml`
- Paystack Testing Guide: `docs/backend/paystack-test-checklist.md`
- Go-Live Checklist: `docs/backend/go-live.md`
- Owner Prerequisites: `docs/backend/needs-from-owner.md`
