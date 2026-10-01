---
title: "Implement Discord new-user notification (issue #262)"
date: 2026-09-30
summary: "TDD implementation of POST /clerk-webhook in the API NotificationModule: fail-closed Svix verification via verifyWebhook with an Express-to-Fetch-Request adapter (red-team Critical fix), user.created only, sanitized [NEW USER] Discord message with allowed_mentions suppressed, res.ok + timeout logging, rawBody bootstrap. 30/30 notification tests incl. 2 self-signed integration tests; full API suite 1146/1146; typecheck green; local smoke 401. Docs: env keys + pinned-image recreate pattern."
---

# Implement Discord new-user notification (issue #262)

## Changes
- `feat(api)` 293ae4d: `clerk-webhook.controller.ts` (adapter + routing + sanitize), `clerk-user-created.schema.ts`, `discord-config.ts`, `sendDiscordMessage` in NotificationService, NotificationModule wiring (`CLERK_WEBHOOK_VERIFIER` factory), `rawBody: true` in main.ts.
- `docs(deploy)` a3b26eb: `.env.example` CLERK_WEBHOOK_SECRET + DISCORD_WEBHOOK_URL; deployment-guide Clerk webhook section; runbook env-only pinned-image recreate.

## Red-team deltas applied before coding
- verifyWebhook requires a web-standard Request; Express req is adapted (`new Request` + `new Headers`).
- Integration tests self-sign Svix HMAC payloads through the REAL verifier (adapter call-shape gate).
- Discord content sanitization (newline collapse, 64-char truncation, 1900 cap, allowed_mentions:{parse:[]}).
- res.ok check + AbortSignal.timeout(5000) + success info log; PII-safe schema-fail logging.

## Verification
- node --test src/notification/*.test.ts: 30/30 pass (incl. tampered-signature 401).
- Full API suite: 1146/1146 pass. API + root typecheck pass.
- Local boot: /health 200; unsigned POST /clerk-webhook -> 401.

## Not done here (operator, post-release)
- Clerk Dashboard endpoint creation, VPS env values, production test event (phase 2 operator steps).

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
