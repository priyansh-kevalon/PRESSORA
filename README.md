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

1. Backend environment:
   Copy `backend/.env.example` to `backend/.env` and configure `MONGODB_URI`, `PORT`, and `CLIENT_ORIGIN`.
2. Frontend environment:
   Copy `frontend/.env.example` to `frontend/.env` and configure `VITE_API_BASE_URL` and `VITE_API_PROXY_TARGET`.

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

## Linting & Production Build

- Backend lint: `cd backend && npm run lint`
- Frontend lint: `cd frontend && npm run lint`
- Frontend production build: `cd frontend && npm run build`
