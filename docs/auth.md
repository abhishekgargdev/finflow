# FinFlow Auth Module

## Overview

The Auth module implements end-to-end authentication, session rotation, email verification, password recovery, Google OAuth sign-in, and sign-in audit logging using a strict layered architecture (`route -> service -> repository -> model`).

## Security Design

1. **HttpOnly JWT Cookies**:
   - Access token (`finflow_session`, 15m TTL) and rotated refresh token (`finflow_refresh`, 7d default or 30d with Remember Me) are stored in `HttpOnly; Secure; SameSite=None` cookies (unpartitioned to support OAuth popup flows inside cross-origin preview frames).
   - Access JWTs embed `tokenVersion`; changing or resetting a password increments `tokenVersion` and revokes all active refresh tokens immediately.
2. **Password Hashing & Anti-Enumeration**:
   - Passwords are hashed with `bcryptjs` (cost factor 12).
   - Missing users run a constant-time dummy bcrypt check; login, forgot-password, and resend-verification return generic responses to prevent email enumeration.
3. **Rate Limiting & Temporary Lockout**:
   - Upstash sliding-window rate limit (`LOGIN_ATTEMPT`: 5 attempts per 15 minutes keyed by `IP + email`).
   - Account-level temporary lockout after 5 consecutive failed password attempts (15-minute cooldown) recorded in `login_history`.
4. **Hashed Single-Use Tokens**:
   - Email verification tokens (24h TTL), password reset tokens (30m TTL), and refresh tokens are generated with 256-bit `crypto.randomBytes` and stored as SHA-256 digests in `auth_tokens` with a MongoDB TTL index on `expiresAt`.
   - Verification and reset tokens are consumed atomically (`findOneAndUpdate` with `usedAt: null`).
5. **Edge Route Protection (`src/middleware.ts`)**:
   - Verifies the access cookie signature via `jose` at the edge for all app routes, redirecting unauthenticated requests to `/login?next=<path>` and redirecting authenticated users away from `/login` and `/signup`.
   - Allows seamless continuation when an active refresh cookie is present so the client can rotate expired access tokens.

## Onboarding Seeding

On credential signup (and first-time Google OAuth sign-in), FinFlow runs a MongoDB transaction (with graceful standalone-instance fallback) to:
- Create the `User` record (`name`, `email`, `passwordHash`, `emailVerified`, `avatar`, `currency`, `timezone`, `locale`, `theme`, `preferences`).
- Seed all default income and expense categories via `seedDefaultCategoriesForUser`.
- Seed a default `Cash` account in the user's chosen currency (`INR` default) via `seedDefaultCashAccountForUser`.

## Endpoints

| Method | Path | Description |
| :--- | :--- | :--- |
| `POST` | `/api/auth/signup` | Create account, seed categories & Cash account, send verify + welcome emails |
| `POST` | `/api/auth/login` | Authenticate with IP+email rate limit, lockout enforcement, remember-me TTL |
| `POST` | `/api/auth/logout` | Revoke refresh token hash & clear auth cookies |
| `POST` | `/api/auth/refresh` | Rotate refresh token and issue fresh access cookie |
| `GET` | `/api/auth/session` | Return authenticated user profile (`401` if unauthenticated) |
| `POST` | `/api/auth/verify-email` | Atomically consume 24h verification token and mark `emailVerified: true` |
| `POST` | `/api/auth/resend-verification` | Re-issue 24h verification email (anti-enumeration) |
| `POST` | `/api/auth/forgot-password` | Issue 30m reset token email (anti-enumeration) |
| `POST` | `/api/auth/reset-password` | Atomically consume reset token, update hash, revoke all sessions |
| `POST` | `/api/auth/change-password` | Authenticated password change with session rotation & other-device revocation |
| `GET` | `/api/auth/history` | Paginated login audit trail scoped to `session.userId` |
| `GET` | `/api/auth/google/url` | Generate Google OAuth authorization URL with browser-bound CSRF state |
| `GET` | `/auth/callback` | Exchange Google OAuth code, attach session cookies, notify opener popup |

## Google OAuth Setup

Configure `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env.local` (or runtime Secrets) and register `<APP_URL>/auth/callback` as an Authorized Redirect URI in Google Cloud Console.
