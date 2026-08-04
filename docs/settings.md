# Settings Module

FinFlow's Settings workspace (`/settings`) organizes user identity, regional preferences, live appearance tokens, multi-channel notifications (including VAPID Web Push), account security (TOTP 2FA, session revocation, login audit, two-step account deletion), AI Advisor privacy controls, Google Sheets integration, data exports/reset, and custom list management across 9 responsive tabs.

## Data Models

### `UserSettings` (`user_settings`)
- One active document per user (`{ userId }` partial unique index where `deletedAt: null`).
- Stores `phone`, pending email re-verification metadata (`pendingEmail`, `pendingEmailTokenHash`, `pendingEmailExpiresAt`), `preferences` (`currency`, `numberFormat`, `dateFormat`, `firstDayOfWeek`, `monthStartDay`, `timezone`, `language`, `defaultAccountId`), `appearance` (`theme`, `accentColor`, `reducedMotion`, `density`), `notifications` (`channels` 6x3 matrix + `quietHours`), `ai` (`enabled`, `preferredProvider`), `security` (`twoFactorEnabled`, AES-256-GCM encrypted TOTP secrets, SHA-256 hashed backup codes, two-step deletion token hash), and `lists.paymentMethods`.
- Core fields (`name`, `currency`, `timezone`, `locale`, `theme`, `preferences.aiEnabled`, `preferences.emailAlerts`, `preferences.weeklyDigest`) are mirrored back onto `UserModel` so Auth, Dashboard, and AI Advisor queries stay fast without extra joins.

### `PushSubscription` (`push_subscriptions`)
- Stores browser Web Push subscriptions (`userId`, `endpoint`, `keys.p256dh`, `keys.auth`, `deviceLabel`, `userAgent`, `lastNotifiedAt`, `deletedAt`) with a partial unique index on `{ userId, endpoint }`.
- Endpoints are SSRF-validated (public HTTPS only; blocks localhost and RFC 1918/link-local hosts). Expired `404`/`410` push endpoints are soft-deleted automatically on dispatch.

## API Endpoints

All routes are wrapped with `withApi()` (authenticated session, CSRF origin check, Zod validation, and sliding-window rate limits):

| Method & Path | Purpose |
| --- | --- |
| `GET /api/settings` | Fetch complete `UserSettingsDTO` (profile, preferences, appearance, notifications, AI usage, 2FA status, custom lists & counts). |
| `PATCH /api/settings` | Persist partial updates with optimistic client cache & live theme/currency sync. |
| `POST /api/settings/avatar` | Upload JPEG/PNG/WebP avatar (<= 500 KB, magic-byte verified via `getStorageProvider()`). |
| `DELETE /api/settings/avatar` | Remove avatar and revert to initials. |
| `POST /api/settings/email-change` | Verify password & send single-use 8-character code to new email via Nodemailer. |
| `POST /api/settings/email-change/confirm` | Verify single-use code, update & verify email, and refresh the signed JWT session cookie. |
| `GET /api/settings/sessions` | List active unrevoked refresh-token sessions with `isCurrent` flag. |
| `DELETE /api/settings/sessions` | Revoke all other active sessions. |
| `DELETE /api/settings/sessions/[id]` | Revoke a single active session. |
| `POST /api/settings/2fa/setup` | Generate Base32 TOTP secret (stored encrypted via AES-256-GCM) and QR data URL. |
| `POST /api/settings/2fa/verify` | Verify 6-digit RFC 6238 code, activate 2FA, and return 8 one-time backup codes. |
| `POST /api/settings/2fa/disable` | Disable 2FA after password + TOTP/backup code verification. |
| `GET / POST / DELETE /api/settings/push` | List, register, or remove Web Push browser subscriptions. |
| `POST /api/settings/push/test` | Send a VAPID-signed test notification to active browser subscriptions. |
| `POST /api/settings/ai/clear-history` | Soft-delete all AI Advisor conversations and messages. |
| `POST /api/settings/data/delete-all` | Soft-delete all user financial data (requires `DELETE ALL DATA` phrase + password). |
| `POST /api/settings/account/delete` | Step 1: verify password + email match and email a single-use deletion code. |
| `POST /api/settings/account/delete/confirm` | Step 2: verify code + password, disconnect Google Sheets, revoke sessions, soft-delete account & clear cookies. |

## Environment Variables (Optional Web Push)

Generate VAPID keys once with `npx web-push generate-vapid-keys`:

```env
NEXT_PUBLIC_VAPID_PUBLIC_KEY=""
VAPID_PRIVATE_KEY=""
VAPID_SUBJECT="mailto:support@finflow.app"
```
