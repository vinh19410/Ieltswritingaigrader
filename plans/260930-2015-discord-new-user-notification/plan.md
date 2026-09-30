---
title: "Discord New-User Registration Notification"
description: "Push a Discord notification to the deploy channel every time a new user registers, via a Clerk user.created webhook on the API."
status: completed
priority: P2
effort: 4.5h
branch: develop
tags: [feature, backend, api, auth, infra]
blockedBy: []
blocks: []
created: 2026-09-30
---

# Discord New-User Registration Notification

## Overview

Every time a NEW USER registers an account, the API pushes a plain-text notification to the SAME Discord channel that already receives deploy notifications. There is no server-side registration event today (users live in Clerk; the `users` Mongo collection is only written on the payment lifecycle — `apps/api/src/subscription/subscription.service.ts:53`, `:129`, `apps/api/src/notification/notification.service.ts:78`, `:95` — never at registration), so a new public endpoint `POST /clerk-webhook` receives Clerk `user.created` events, verifies the Svix signature fail-closed, and best-effort POSTs a short ops message to the Discord incoming webhook. "Same channel as deploy" means mechanically: the API runtime env var `DISCORD_WEBHOOK_URL` holds the same webhook URL value as the GitHub Actions secret `DISCORD_WEBHOOK_URL` used by the `notify_discord` job (`.github/workflows/deploy-api.yml:282`).

## Key Design Decisions

- New controller `apps/api/src/notification/clerk-webhook.controller.ts` registered in NotificationModule (module placement follows the SePay public webhook at `apps/api/src/payment/sepay-public-webhook.controller.ts`; note the SePay precedent does NOT cover signature verification or raw-body handling — the raw-body → verifier adapter below has no in-repo precedent).
- Signature verification fail-closed: invalid/missing Svix signature returns 401. Handle ONLY `user.created`; all other event types return 200 no-op so Clerk does not retry.
- Verified red-team: `verifyWebhook` from `@clerk/backend/webhooks` (3.4.13) requires a **web-standard Fetch `Request`** (`request.headers.get()` + `await request.text()`), NOT an Express `{ headers, rawBody }` object. The controller reads `@Req() req` and adapts: `new Request('http://clerk.local/clerk-webhook', { method: 'POST', headers: new Headers(req.headers), body: req.rawBody })` before calling the verifier. A self-signed integration test (HMAC via node:crypto, Svix scheme) exercises the real verifier through this adapter.
- Discord send never fails the webhook response; errors are logged. `res.ok` is checked (a revoked webhook URL resolves 401/404 without rejecting — must log, not swallow silently). Unset `DISCORD_WEBHOOK_URL` skips silently — mirrors the CI skip behavior (`deploy-api.yml:300-302`) and lets dev/CI boot without it. Fetch is bounded by `AbortSignal.timeout(5000)`; the send is awaited best-effort (the 200 response reflects the send outcome, reducing Clerk retries).
- `rawBody: true` added to `NestFactory.create` (`apps/api/src/main.ts:17`) because Svix verification needs the raw request body.
- Verification seam: the Svix verifier is injected as a provider token so controller routing logic is unit-testable without forging signatures; one integration test additionally runs the REAL verifier with a self-signed payload so a call-shape mismatch cannot ship green.
- Non-goals: no other Clerk events, no dedupe/persistence, no retry queue, no admin UI.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [API Implementation and Unit Tests](./phase-01-api-discord-webhook-implementation.md) | Pending |
| 2 | [Env Docs and Production Webhook Setup](./phase-02-env-docs-and-production-webhook-setup.md) | Pending |

## Dependencies

- Phase 2 depends on Phase 1: the production endpoint must exist (deployed to the VPS via the normal `main` push pipeline) before the Clerk Dashboard webhook can be created and tested. Features merge into `develop`; deploys trigger from `main`.
- No new npm dependency is expected: `@clerk/backend` ^3.4.13 (`apps/api/package.json:35`) exports `verifyWebhook` from `@clerk/backend/webhooks` (red-team verified: exists and requires a Fetch `Request`; return shape is `{ type, object, data, event_attributes }` — destructure `{ type, data }` works). The verifier always receives `signingSecret` explicitly: the SDK's env fallback reads `CLERK_WEBHOOK_SIGNING_SECRET`, a DIFFERENT name from this plan's `CLERK_WEBHOOK_SECRET`. Fallback = add `svix` (its call shape takes plain header objects + string body directly). Node >=22 global `fetch`/`Request`/`Headers` cover the Discord POST and the adapter.

## Success Criteria

- [ ] `pnpm --filter @writebuddy/api test` passes, including the new `clerk-webhook.controller.test.ts` (unit matrix + a self-signed integration test through the real verifier/adapter) and `sendDiscordMessage` tests (test script already globs `src/notification/*.test.ts`, `apps/api/package.json:19`).
- [ ] `pnpm --filter @writebuddy/api typecheck` and root `pnpm run typecheck` pass.
- [ ] Local smoke: `curl -X POST http://localhost:9001/clerk-webhook -H 'Content-Type: application/json' -d '{}'` returns 401 (fail-closed, no Svix headers).
- [ ] Production: a Clerk "Send test event" for `user.created` produces a message in the SAME Discord channel that receives deploy notifications, confirmed by the operator.
- [ ] `apps/api/.env.example` documents `CLERK_WEBHOOK_SECRET` and `DISCORD_WEBHOOK_URL`; `docs/deployment-guide.md` and `docs/docker-hub-vps-deploy-runbook.md` cover the API runtime env keys and Clerk Dashboard setup.

## Red Team Review

### Session — 2026-09-30
**Findings:** 11 (11 accepted, 0 rejected)
**Severity breakdown:** 4 Critical, 2 High, 5 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | `verifyWebhook@3.4.13` requires a web-standard Fetch `Request` (`headers.get()` + `text()`); plan passed Express `{headers, rawBody}` → every real Clerk event would 401 in production while all planned tests stay green | Critical | Accept | Phase 1 Architecture/Steps, plan.md |
| 2 | Test seam (fake verifier only) + `typeof` export check cannot detect a call-shape mismatch; fail-closed smoke (401) masks "reject correctly" vs "reject everything" | Critical | Accept | Phase 1 test matrix, plan.md Success Criteria |
| 3 | Phase 2 `docker compose up -d api` does not pin the image: CI passes `WRITEBUDDY_API_IMAGE` per-command, server `.env` holds `latest` → recreate from stale local image (404 instead of 401, or accidental prod downgrade) | Critical | Accept | Phase 2 step 6, runbook docs |
| 4 | Discord content injection: self-service signup lets a user set `first_name` to `@everyone` or a fake `[FAILURE]` deploy alert on the ops channel; >2000-char content gets silently dropped | High | Accept | Phase 1 message sanitize spec + matrix |
| 5 | `res.ok` unchecked: a revoked Discord webhook URL resolves 401/404 without rejecting → feature dies silently forever | High | Accept | Phase 1 requirements + matrix |
| 6 | Fetch has no timeout (undici ~300s header timeout) and "fire-and-forget" wording contradicts the awaited send | Medium | Accept | Phase 1 architecture (`AbortSignal.timeout(5000)`, awaited best-effort) |
| 7 | Phase 2 gates on a success "send log line" that Phase 1 never required | Medium | Accept | Phase 1 requirements (success info log) |
| 8 | "Schema fail → logs an error" invites logging the zod error object (contains email/PII), contradicting the plan's own PII rule; Sentry filter captures unexpected throws on public endpoints | Medium | Accept | Phase 1 requirements (log type + data.id + issue codes only) |
| 9 | Wrong line cite: `notify_discord` job defined at `deploy-api.yml:282`, not `:292` | Medium | Accept | plan.md Overview |
| 10 | Overview claimed the `users` collection is "only written" at `subscription.service.ts:53`; other payment-lifecycle write sites exist (`:129`, `notification.service.ts:78`,`:95`) — conclusion (no registration-time write) unchanged | Medium | Accept | plan.md Overview |
| 11 | "Mirrors the SePay precedent" is misleading: SePay has no signature verification, no raw body, no `@Req()`; risk table lacked the real call-shape risk | Medium | Accept | plan.md Key Design Decisions, Phase 1 Context Links/Risk |

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01-api-discord-webhook-implementation.md, phase-02-env-docs-and-production-webhook-setup.md
- Decision deltas checked: 11 (adapter shape, integration test, image pinning, sanitize, res.ok, timeout, success log, log spec, 2 cite fixes, precedent wording)
- Reconciled stale references: 5 (`{headers, rawBody}` call in phase-01 Architecture + Steps + Related Code Files; `verifyWebhook(request, {signingSecret})` step; `notify_discord:292`; "fire-and-forget" in plan.md + phase-01; svix fallback note now mentions its plain-object shape)
- Unresolved contradictions: 0

<!-- slug: 260930-2015-discord-new-user-notification -->
