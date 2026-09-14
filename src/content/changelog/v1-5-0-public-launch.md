---
version: v1.5.0
title: Public Marketing Site, Route Groups, Command Palette & PWA Finalization
releasedAt: 2026-09-14
category: Release
summary: Launched the public marketing website, Next.js route group architecture, offline IndexedDB queue, dynamic OG images, and hardened security headers.
---

### Highlights

- **Public Marketing & Route Architecture**: Split routes into `(public)`, `(auth)`, `(app)`, and `(admin)` groups with edge middleware redirects (`?next=<path>`) and role guarding.
- **SEO & Content Engine**: Added per-page metadata, dynamic `/api/og` social images, `sitemap.xml`, `robots.txt`, JSON-LD structured data, markdown Blog + RSS feed, and Changelog pages.
- **Contact & Newsletter**: Added rate-limited Contact form (`3/hr/IP` with honeypot + Nodemailer notifications) and double opt-in Newsletter subscriptions.
- **PWA Offline Queue**: Added IndexedDB offline capture for expenses and income, Background Sync replay, maskable 192/512 icons, and interactive update-available toasts.
- **Security & Performance**: Added CSP/HSTS headers, CSRF origin validation, NoSQL operator key blocking, dynamic chart imports, and a `Ctrl/Cmd+K` Command Palette.
