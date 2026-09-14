---
version: v1.3.0
title: One-Click Google Sheets Sync & AI Financial Advisor
releasedAt: 2026-07-20
category: Integration
summary: Added least-privilege Google Sheets mirroring across nine formatted tabs alongside a PII-stripped multi-provider AI Financial Advisor and what-if simulator.
---

### Highlights

- **Google Sheets Mirror**: Connects once with `spreadsheets` + `drive.file` scopes, encrypts refresh tokens with AES-256-GCM, and syncs all nine modules into a formatted `FinFlow Data` workbook with a Summary tab and chart.
- **AI Financial Advisor**: Provider-agnostic service supporting 6-key Gemini rotation, xAI Grok, and NVIDIA NIM with server-side database grounding and interactive SIP/loan simulators.
- **Automated Cron Jobs**: Added Vercel Cron pipelines for recurring transactions, price refreshes, overdue loans, document expiry, weekly insights, and daily Sheets sync.
