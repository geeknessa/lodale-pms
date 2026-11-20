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
npm run db:seed:demo   # seed demo accounts (disabled in NODE_ENV=production)
npm run db:reset:test  # reset & migrate *_test database only
```

### Running
```bash
npm run dev            # start API server in watch mode
npm start              # start API server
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

