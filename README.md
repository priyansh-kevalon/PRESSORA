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
