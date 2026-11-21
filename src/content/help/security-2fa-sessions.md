---
slug: security-2fa-sessions
title: Two-Factor Authentication (2FA) & Session Security
category: security
summary: Protect your FinFlow account with TOTP authenticator apps, backup codes, and active device session management.
keywords: 2fa, totp, authenticator, backup codes, sessions, password, cookies, security
updatedAt: 2026-12-15
readMinutes: 4
related: security-trash-activity-log, ai-privacy-disclaimers, imports-google-sheets-sync
---

# Two-Factor Authentication (2FA) & Session Security

FinFlow protects your workspace using `httpOnly` signed JWT cookies, bcrypt password hashing, rate-limited authentication routes, and optional RFC 6238 TOTP two-factor authentication.

## Enabling 2FA

1. Go to **Settings → Security** and click **Enable 2FA**.
2. Scan the QR code with an authenticator app (Google Authenticator, 1Password, Authy, or Bitwarden).
3. Enter the 6-digit verification code to confirm setup.
4. Save your single-use **Backup Codes** in a secure password manager in case you lose access to your device.

## Reviewing Active Sessions

Inside **Settings → Security → Active Sessions**, view every signed-in browser/device with its last activity timestamp and revoke any unfamiliar session immediately.

## Signing Out Safely on Shared Devices

Clicking **Sign Out** revokes your refresh session on the server, clears auth cookies, wipes TanStack Query memory caches, and instructs the PWA service worker to purge cached private API responses.
