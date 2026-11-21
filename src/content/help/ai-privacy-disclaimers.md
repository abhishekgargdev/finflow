---
slug: ai-privacy-disclaimers
title: AI Privacy, PII Redaction & Provider Controls
category: ai
summary: Learn how FinFlow strips personally identifiable information before sending prompts and how to clear AI chat history.
keywords: ai privacy, pii, redaction, gemini, grok, nvidia, disclaimer, clear history
updatedAt: 2026-12-15
readMinutes: 3
related: ai-advisor-chat-simulator, security-2fa-sessions, security-trash-activity-log
---

# AI Privacy, PII Redaction & Provider Controls

Your financial data deserves strict privacy boundaries before any prompt leaves FinFlow servers.

## Automatic PII Stripping

Before FinFlow calls an AI provider, the server strips personal identifiers—including your full name, email address, phone numbers, raw bank account numbers, PAN/tax identifiers, and counterparty contact details—passing only anonymized category totals, percentages, and portfolio summaries.

## No Hallucinated Numbers

FinFlow separates math from language generation:

- Account balances, XIRR, P&L, loan schedules, and tax totals are computed deterministically in TypeScript and MongoDB pipelines.
- AI providers only interpret and explain those verified numbers.

## Managing Your AI Settings

Visit **Settings → AI** to choose your preferred tone, toggle automated weekly insights, or permanently clear past AI conversation history at any time.

> Educational information, not financial advice. Always verify investment and tax decisions with a qualified professional.
