# Walang Takas ni Clyvs (12 Herbs) – Authentication & Account Management

This repository contains a working authentication foundation for **Walang Takas ni Clyvs** using:

- **Backend:** Express.js (TypeScript), Drizzle ORM, Neon PostgreSQL
- **Frontend:** React + Vite + TypeScript
- **Brand/UI:** "Walang Takas ni Clyvs" with 12 Herbs logo (`client/public/logo.webp`)
- **Auth:** Secure HttpOnly cookie sessions, Argon2id password hashing, rate limiting, password reset, email change verification

## Features implemented

### Authentication
- Login with email + password
- Show/hide password toggle
- Remember me option (longer session TTL)
- Loading state during authentication
- Validation and error messages
- Forgot password flow with email reset link
- Password reset with token expiration
- Secure logout (session revocation + cookie clear)
- Session expiration (DB-backed expiry, revoked sessions rejected)
- Protected API routes and protected frontend routes
- Guest-only login route redirect when already authenticated
- Login rate limiting
- No plaintext passwords; Argon2id hashing
- No auth secrets/tokens stored in frontend localStorage
- Secure HttpOnly session cookie (`SameSite=Lax`, `Secure` in production)

### Account management
- View account profile
- Update display name
- Change email (verification link sent to new email)
- Change password (requires current password; revokes sessions)
- Secure logout

### Authorization / setup
- Single owner/admin role model
- Public registration disabled
- Secure owner setup via:
  - `POST /api/auth/setup-owner` with `OWNER_SETUP_TOKEN` (when configured), or
  - CLI script: `npm run setup:owner` in `server/`
- Private routes require authentication (sessions/participants/settings/reports placeholders included)

## Project structure

```text
.
├── .env.example
├── README.md
├── client/                 # React frontend
│   ├── src/
│   │   ├── auth/           # Auth context
│   │   ├── components/     # Protected/guest route guards, layout
│   │   ├── pages/          # Login, forgot/reset, account, verify email
│   │   ├── api.ts          # API client (credentials included)
│   │   └── App.tsx
│   └── vite.config.ts      # Proxies /api to backend
└── server/                 # Express backend
    ├── drizzle/            # SQL migration + journal
    └── src/
        ├── config/         # Env validation
        ├── db/             # Drizzle schema + Neon connection
        ├── lib/            # crypto, cookies, password, email, validation
        ├── middleware/     # auth, validation, rate limiting
        ├── routes/         # /api/auth routes
        ├── services/       # auth business logic
        └── scripts/        # owner setup script
```

## Database tables (Drizzle)

- `users`
  - email (unique), password hash, display name, role, pending email verification fields, timestamps
- `user_sessions`
  - user FK, hashed session token (unique), remember_me, expires_at, revoked_at, last_used_at, ip/user agent, timestamps
- `password_reset_tokens`
  - user FK, hashed token (unique), expires_at, used_at, timestamps

Schema: `server/src/db/schema.ts`  
Migration: `server/drizzle/0000_auth_init.sql`

## Setup

### 1. Prerequisites
- Node.js 20+
- Neon PostgreSQL database

### 2. Configure environment
Copy `.env.example` to `server/.env` and fill values:

```bash
# from repo root
cp .env.example server/.env
```

Required:
- `DATABASE_URL` – Neon connection string
- `CLIENT_ORIGIN` – frontend origin (default `http://localhost:5173`)
- `APP_URL` – frontend URL used in emailed links

Optional but recommended:
- SMTP settings for real password reset / email verification delivery
- `OWNER_SETUP_TOKEN` for secure HTTP owner setup

### 3. Install dependencies

```bash
cd server && npm install
cd ../client && npm install
```

### 4. Run database migration

From `server/` with `DATABASE_URL` configured:

```bash
npm run db:migrate
```

(You can also use `npm run db:push` during development.)

### 5. Create the owner account

Option A – CLI (secure local setup):

```bash
cd server
npm run setup:owner
```

Option B – HTTP setup endpoint (only when `OWNER_SETUP_TOKEN` is set and no owner exists):

```bash
curl -X POST http://localhost:3001/api/auth/setup-owner \
  -H "Content-Type: application/json" \
  -d '{"setupToken":"YOUR_TOKEN","email":"owner@example.com","password":"StrongPassword123","displayName":"Owner"}'
```

### 6. Run the app

Backend:

```bash
cd server
npm run dev
```

Frontend:

```bash
cd client
npm run dev
```

- Frontend: http://localhost:5173
- Backend: http://localhost:3001
- Vite proxies `/api` to the backend.

## API endpoints (auth)

- `POST /api/auth/login` – login (rate limited)
- `POST /api/auth/logout` – logout current session (auth required)
- `POST /api/auth/logout-all` – revoke all sessions (auth required)
- `GET /api/auth/me` – current user (auth required)
- `POST /api/auth/forgot-password` – request reset email (rate limited, non-enumerating)
- `POST /api/auth/reset-password` – reset password with token
- `POST /api/auth/change-password` – change password (auth required, revokes sessions)
- `PATCH /api/auth/profile` – update display name (auth required)
- `POST /api/auth/change-email` – request email change verification (auth required)
- `POST /api/auth/verify-email-change` – verify new email token
- `POST /api/auth/setup-owner` – one-time secure owner setup

## Security notes

- Passwords hashed with **Argon2id**.
- Sessions are random tokens; only **SHA-256 hashes** are stored in DB.
- Session cookie: `HttpOnly`, `SameSite=Lax`, `Secure` in production, path `/`.
- Session expiration enforced in DB; revoked/expired sessions rejected.
- Login and forgot-password endpoints are rate-limited.
- Password reset and email-change tokens are hashed, expiring, single-use.
- Password reset revokes active sessions.
- Auth responses avoid account enumeration on forgot-password.
- No credentials or tokens stored in `localStorage`.
- CORS restricted to configured client origin with credentials.

## Security testing checklist

Manual / integration tests to run against a configured environment:

- **Valid login:** correct owner email/password returns 200, sets session cookie, `/api/auth/me` returns user.
- **Invalid password:** returns 401, no session cookie set.
- **Invalid email:** returns 401 (same shape as invalid password).
- **Logout:** POST `/api/auth/logout` clears cookie; subsequent `/api/auth/me` returns 401.
- **Session expiration:** set short TTL or expire DB row; protected requests return 401.
- **Unauthorized API requests:** `/api/auth/me`, `/api/private/ping`, account routes without cookie return 401.
- **Password reset:** forgot-password creates token/email; reset-password with valid token succeeds and invalidates sessions; old/used token rejected.
- **Cookie security:** verify `HttpOnly`, `SameSite=Lax`, `Secure` (prod), no token in localStorage.
- **Login rate limiting:** >10 attempts in 15 min returns 429.
- **Protected frontend routes:** `/account`, `/sessions`, `/participants`, `/settings`, `/reports` redirect to `/login` when unauthenticated; `/login` redirects to `/account` when authenticated.

## Notes / limitations

- Email delivery requires SMTP config. Without SMTP, the server logs email content to the console (development fallback) so flows can be tested locally.
- This is a foundation; private domain modules (sessions/participants/settings/reports) are protected placeholders to be expanded.
- For production, run behind HTTPS, set `NODE_ENV=production`, use strong secrets/tokens, and add CSRF protection strategy appropriate for your deployment (SameSite+origin checks are a baseline; consider CSRF tokens for cross-site scenarios).
