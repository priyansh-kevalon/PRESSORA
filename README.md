# PRESSORA

AI-Powered Newspaper Automation and Editorial Management Platform.

## Architecture Overview

PRESSORA is structured as a modular MERN stack monorepo with separate `frontend/` and `backend/` applications:

- **Frontend (`frontend/`)**: React 19, Vite, Tailwind CSS v4, React Router, Axios.
- **Backend (`backend/`)**: Node.js, Express.js, Mongoose (MongoDB), Helmet, CORS, Morgan, centralized error handling.

## Project Structure

```text
PRESSORA/
├── backend/
│   ├── .env.example
│   ├── eslint.config.js
│   ├── package.json
│   └── src/
│       ├── config/         # Environment & MongoDB connection management
│       ├── controllers/    # HTTP request handlers
│       ├── middlewares/    # 404 & centralized error handling
│       ├── models/         # Mongoose schemas (ready for domain models)
│       ├── routes/         # Versioned API routing (/api/v1)
│       ├── services/       # Business logic layer
│       ├── utils/          # ApiError, ApiResponse, asyncHandler
│       ├── app.js          # Express app setup
│       └── server.js       # Server bootstrap & graceful shutdown
└── frontend/
    ├── .env.example
    ├── eslint.config.js
    ├── index.html
    ├── package.json
    ├── vite.config.js      # Vite configuration with /api dev proxy
    └── src/
        ├── components/     # Reusable UI & layout components
        ├── config/         # Frontend environment configuration
        ├── hooks/          # Custom React hooks
        ├── pages/          # Route-level page views
        ├── routes/         # Application router
        ├── services/       # Axios API client & endpoint services
        ├── styles/         # Tailwind CSS theme & global styles
        ├── App.jsx
        └── main.jsx
```

## Environment Setup

Copy the example files and fill in environment-specific values. Do **not** commit real secrets.

1. **Backend**: copy `backend/.env.example` to `backend/.env`.
   - Core: `NODE_ENV`, `PORT`, `MONGODB_URI`, `DB_REQUIRED`, `API_PREFIX`
   - URLs/CORS: `FRONTEND_URL`, `BACKEND_URL`, `CLIENT_ORIGIN`
   - Proxy/cookies (Render): `TRUST_PROXY`, `COOKIE_SAME_SITE` (`none` for cross-origin HTTPS, `lax` for same-origin/local)
   - Auth: `JWT_SECRET`, `JWT_EXPIRES_IN`, `JWT_REMEMBER_EXPIRES_IN`, rate-limit vars
   - Contact/public: `CONTACT_RATE_LIMIT_MAX`
   - Optional integrations: SMTP, AI provider, RSS, verification scheduler/settings
2. **Frontend**: copy `frontend/.env.example` to `frontend/.env`.
   - `VITE_APP_NAME` - UI display name
   - `VITE_BACKEND_ORIGIN` - backend origin for split-origin deployment (e.g. `https://<backend>.onrender.com`); leave empty for same-origin/local proxy
   - `VITE_API_BASE_URL` - shared `/api/v1` client base (default `/api/v1`; can be absolute)
   - `VITE_AUTH_API_BASE_URL` - optional `/api` auth/module base override (defaults to derived backend origin + `/api`)
   - `VITE_API_PROXY_TARGET` - Vite dev proxy target for `/api` (local dev only)

## Running Independently

### Backend
```bash
cd backend
npm install
npm run dev
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

## Platform Super Admin Bootstrap

Create and verify the account through the normal PRESSORA registration flow, then grant platform access explicitly from the backend directory:

```bash
cd backend
npm run grant-platform-admin -- admin@example.com
```

The command requires the existing account to be active and email-verified. It creates a separate Platform Super Admin identity and records a bootstrap audit event; it does not change `User.role` or organization memberships. Once provisioned, use `/platform/super-admin` to review organizations, platform accounts, and audited platform actions.

## Organization Owner Controls

Organization ownership is represented only by `Organization.owner`; owners keep the existing `Admin` membership role and permissions. The organization owner can suspend/reactivate the organization or transfer ownership to another active Admin in that same organization. Transfers require the owner's current password and the exact confirmation text `TRANSFER OWNERSHIP`, and are recorded in the organization activity log. Ownership must be transferred before the current owner's Admin membership can be demoted, suspended, or removed. Owner controls are available at `/dashboard/organization-owner`; ordinary Admins retain existing team and organization-profile permissions.

## Designer and Prepress Workspaces

Designer and Prepress Operator are organization membership roles with separate workspaces at `/dashboard/designer` and `/dashboard/prepress`. Designers can work on assigned newspaper/page layouts, use authorized templates, preview designs, and review production feedback. Prepress Operators can inspect assigned approved editions, run print-readiness checks, preview print output, and report production issues. Edition and assignment scope is enforced by the backend; neither role can approve articles or publish editions, and Designer template changes remain restricted to authorized roles.

## Additional Role Workspaces and Reader Accounts

Advertising Managers use `/dashboard/advertising` for organization-scoped inventory, campaign bookings, schedules, and capacity summaries. Collection Managers and Operators use `/dashboard/collection-manager` and `/dashboard/collection-operator`; collection work is limited to assigned centers, and only managers can triage submissions or assign operators. Verification Officers and Supervisors use `/dashboard/verification-officer` and `/dashboard/verification-supervisor`; officer access is report-assignment-scoped, while supervisors can assign reports. Auditors have read-only organization audit history at `/dashboard/auditor`. Draw Officers see only their own generic scoped assignments at `/dashboard/draw-officer`; no draw, lottery, or prize workflow is configured.

Reader and Participant accounts register and sign in separately at `/reader/register` and `/reader/login`. Their dashboard routes (`/dashboard/reader` and `/dashboard/participant`) use a separate audience cookie and account model, not newsroom users or organization memberships. Audience article endpoints expose only published stories from active organizations and publications; bookmarks, reading history, and preferences are private to the audience account. Participant accounts currently use reader features because no separate participation program is configured.

## Local Role Demo Accounts

From `backend/`, run `npm run seed-local-demo` to create local-only demo accounts and one `PRESSORA Local Demo Organization`. The script sets a process-local database URI before loading models and connects only to the hard-coded loopback database `mongodb://127.0.0.1:27017/pressora_local_demo`; `.env` cannot redirect it to another database. It refuses to overwrite an existing account or organization. Re-running a completed setup preserves its existing accounts and passwords.

The generated credentials report is stored at `%LOCALAPPDATA%\PRESSORA\local-demo-credentials.json`, outside the repository. Keep it private. The demo creates separate accounts for Platform Super Admin, all 16 organization membership roles (`Admin`, `Editor`, `Journalist`, `StateManager`, `EditionManager`, `ChiefEditor`, `Reporter`, `Designer`, `PrepressOperator`, `AdvertisingManager`, `CollectionManager`, `CollectionOperator`, `VerificationOfficer`, `VerificationSupervisor`, `DrawOfficer`, and `Auditor`), and separate `Reader` and `Participant` audience accounts (at `/reader/login`). The platform identity has no organization membership; the Admin owner account remains an `Admin` membership and owns the organization through `Organization.owner`. Scoped roles (`StateManager`, `EditionManager`, `Designer`, `PrepressOperator`, `CollectionManager`, and `CollectionOperator`) receive scoped assignments on demo Maharashtra resources while an extra Gujarat publication/edition remains unassigned to verify scope restrictions.

To run the application against this demo database without changing saved environment files, start a separate backend on port `5001` with process-only `MONGODB_URI=mongodb://127.0.0.1:27017/pressora_local_demo` and start/restart Vite with process-only `VITE_API_PROXY_TARGET=http://127.0.0.1:5001`. Do not point the demo setup or test server at production MongoDB.

## Linting, Tests & Production Build

- Backend lint: `cd backend && npm run lint`
- Backend tests: `cd backend && npm test`
- Frontend lint: `cd frontend && npm run lint`
- Frontend tests: `cd frontend && npm test`
- Frontend production build: `cd frontend && npm run build`

## API Routing (Current)

The backend currently uses a mixed routing layout:

- Most feature APIs are mounted under `/api/*` (for example `/api/auth`, `/api/articles`, `/api/verification`).
- `backend/src/routes/index.js` mounts health and contact routes at `env.apiPrefix` (default `/api/v1`), so health is served at `/api/v1/health` and contact at `/api/v1/contact`.
- Frontend `authApiClient` uses base `/api` for most authenticated feature calls.
- Frontend `apiClient` uses `VITE_API_BASE_URL` (default `/api/v1`) for shared/versioned calls such as health/contact.

This is the documented current state for compatibility. Any API path migration should be done only after verifying all frontend/backend consumers and adding compatibility handling.

## Render Production Configuration (No Deploy)

- **Frontend (Render Static Site):** root `frontend`, build `npm install && npm run build`, publish `dist`, add SPA rewrite `/* -> /index.html`. Set `VITE_BACKEND_ORIGIN=https://<backend>.onrender.com`.
- **Backend (Render Web Service):** root `backend`, build `npm install`, start `npm start`, health check `/api/v1/health`. Set `NODE_ENV=production`, `TRUST_PROXY=1`, `COOKIE_SAME_SITE=none`, `CLIENT_ORIGIN`/`FRONTEND_URL=https://<frontend>.onrender.com`, `BACKEND_URL=https://<backend>.onrender.com`, strong `JWT_SECRET`, and Atlas `MONGODB_URI`.
- **Secrets:** do not put SMTP/AI/JWT/Mongo secrets in `VITE_*` frontend vars. Use Render secret env vars.

## Continuous Integration

GitHub Actions workflow: `.github/workflows/ci.yml`.

- Backend job: `npm ci`, lint, tests (`NODE_ENV=test`)
- Frontend job: `npm ci`, lint, tests, production build
- Uses Node 20.x and 22.x matrix and requires no production secrets.
