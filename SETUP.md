# ReWear Connect — Setup & Verification Guide

This guide covers running ReWear Connect locally, running automated tests (against a real PostgreSQL engine via PGlite), and deploying to **Supabase + Render + Vercel**.

## Project structure

```text
├── database/
│   ├── 001_schema.sql             # PostgreSQL tables, CHECK bounds, FK indexes, RLS
│   ├── 002_views_and_triggers.sql # Computed views (needs, inventory, impact) & updated_at triggers
│   └── 003_seed.sql               # Seed instructions
├── server/                        # Node.js + Express REST API
│   ├── src/
│   │   ├── middleware/            # HTTP-only JWT auth, role/verification guards, Zod validation
│   │   ├── services/              # Matching (Haversine + 100-pt score), workflow state machine, storage
│   │   ├── modules/               # auth, organizations, needs, donations, pickups, admin
│   │   └── scripts/               # migrate.js, seed.js
│   └── tests/                     # matching, workflow, and full end-to-end API + DB tests
└── client/                        # React (Vite) + Bootstrap + Leaflet frontend
    ├── vercel.json                # Proxies /api/* to Render + SPA fallback
    └── src/                       # Dashboards per role, collection map, pin picker, timeline
```

## 1. Local setup

Requires **Node.js 20+** and a PostgreSQL database (Supabase or local Postgres).

```bash
# Install server dependencies and run tests (no external DB needed for tests)
cd server
npm install
npm test

# Configure server environment
cp .env.example .env
# Edit DATABASE_URL and JWT_SECRET in server/.env

# Apply SQL schema and seed sample accounts
npm run migrate
npm run seed

# Start Express API (http://localhost:5000)
npm run dev
```

In a second terminal:

```bash
cd client
npm install
npm run dev   # http://localhost:5173 (proxies /api -> localhost:5000)
```

### Demo accounts created by `npm run seed`

Default password: `ReWearDemo@2027` (override with `SEED_PASSWORD`).

| Email | Role | Status |
| --- | --- | --- |
| `admin@rewear.demo` | Admin | Active |
| `donor@rewear.demo` | Donor | Active |
| `org@rewear.demo` | Organization | Verified (with 3 open needs & 1 collection point) |
| `pending-org@rewear.demo` | Organization | Pending (for testing admin verification) |
| `volunteer@rewear.demo` | Volunteer | Approved |

## 2. Production deployment (free tier)

1. **Supabase**: Create `rewear-dev` and `rewear-live` in Singapore.
   - Disable the unused Supabase Data API; RLS is already enabled on every table by `001_schema.sql`.
   - Create a private Storage bucket named `donation-photos`.
   - Run `database/001_schema.sql` and `database/002_views_and_triggers.sql` (or `npm run migrate` with `DATABASE_URL` set to the **Session Pooler** URL on port 5432).
2. **Render**: Web service with Root Directory `server`, Build Command `npm ci`, Start Command `npm start`, Health Check Path `/api/health`.
   - Environment variables: `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_PHOTO_BUCKET=donation-photos`.
3. **Vercel**: Import repository with Root Directory `client`.
   - Update `YOUR-API.onrender.com` in `client/vercel.json` to your Render service URL.
   - Because `/api/*` is rewritten by Vercel, HTTP-only login cookies stay same-origin.

## 3. Core API endpoints

- `GET /api/health`
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/auth/notifications`, `PATCH /api/auth/notifications/:id/read`
- `GET /api/organizations/public/collection-points`, `GET /api/organizations/public/impact`
- `GET /api/organizations/me`, `PATCH /api/organizations/me`, `POST /api/organizations/me/collection-points`
- `GET /api/organizations/me/donations`, `GET /api/organizations/me/inventory`, `GET /api/organizations/me/distributions`
- `GET /api/needs`, `GET /api/needs/mine`, `POST /api/needs`, `PATCH /api/needs/:id/status`
- `POST /api/donations/match`, `GET /api/donations/mine`, `POST /api/donations`, `GET /api/donations/:id`
- `POST /api/donations/:id/{accept,decline,cancel,receive,inspect,sort,unsuitable,distribute,report}`
- `GET /api/pickups/profile`, `GET /api/pickups/available`, `GET /api/pickups/mine`
- `POST /api/pickups/:donationId/{assign,collect}`
- `GET /api/admin/overview`, `PATCH /api/admin/organizations/:id/review`, `POST /api/admin/organizations/:id/collection-points`
- `PATCH /api/admin/volunteers/:id/review`, `PATCH /api/admin/donations/:id/clear-report`
