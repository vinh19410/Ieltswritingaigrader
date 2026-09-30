---
title: "Phase 1: API Implementation and Unit Tests"
status: todo
priority: P1
effort: 3h
---

# Phase 1: API Implementation and Unit Tests

## Context Links

- SePay webhook precedent (public-controller MODULE placement only — it has NO signature verification, NO raw body, NO `@Req()`): `apps/api/src/payment/sepay-public-webhook.controller.ts`
- Deploy Discord message style (plain text, Vietnamese ops tone): `.github/workflows/deploy-api.yml:282-357`, message template at `:342-347`
- Namespaced config precedent: `apps/api/src/config/payment-config.ts:3-14` (`registerAs`)
- Service to extend: `apps/api/src/notification/notification.service.ts` (currently 145 lines)
- Module to wire: `apps/api/src/notification/notification.module.ts` (`ConfigModule.forFeature` pattern at `:7`)
- Global ThrottlerGuard (why `@SkipThrottle()` is needed): `apps/api/src/app.module.ts:74-77`
- Bootstrap to modify: `apps/api/src/main.ts:17` (`NestFactory.create(AppModule)` today, no `rawBody`)
- Existing test style to follow: `apps/api/src/notification/notification.service.test.ts` (node:test + node:assert/strict, constructor-injected fakes)

## Overview

Implement the `POST /clerk-webhook` endpoint, the Discord sender method, and the config wiring, with unit tests. No env/docs changes in this phase (Phase 2).

## Key Insights

- Clerk webhook signature verification (Svix) requires the RAW request body. Nest only exposes it after `rawBody: true` on `NestFactory.create`; the controller then reads `req.rawBody` (Buffer) via `@Req()`.
- RED-TEAM VERIFIED: `verifyWebhook` from `@clerk/backend/webhooks` (3.4.13) takes a **web-standard Fetch `Request`** — internally it calls `request.headers.get('svix-id')` and `await request.text()`. An Express `req` (`headers` plain object, `rawBody` Buffer) does NOT satisfy this contract. The controller MUST adapt: `new Request('http://clerk.local/clerk-webhook', { method: 'POST', headers: new Headers(req.headers), body: req.rawBody })` (Node 22 globals). It returns `{ type, object, data, event_attributes }` — destructure `{ type, data }`. Always pass `signingSecret` explicitly (the SDK env fallback reads `CLERK_WEBHOOK_SIGNING_SECRET`, a different name). Pre-approved fallback if the adapter path fails in practice: add `svix` (its `new Webhook(secret).verify(bodyString, plainHeadersObject)` matches Express directly).
- The API test script already globs `src/notification/*.test.ts` (`apps/api/package.json:19`), so colocated tests are picked up with NO `package.json` change.
- NotificationService constructor reads `CLERK_SECRET_KEY` via `getOrThrow` (`notification.service.ts:43`) and would crash boot when unset. The new `CLERK_WEBHOOK_SECRET` must NOT follow that pattern — read lazily with a default so dev/CI still boots; the endpoint fails closed (401) instead.

## Requirements

- [ ] `POST /clerk-webhook` is public, `@SkipThrottle()`, and returns 401 `UnauthorizedException` when the Svix signature is missing/invalid or `CLERK_WEBHOOK_SECRET` is unset.
- [ ] Only `user.created` triggers a Discord send; every other event type returns `200 { received: true }` without sending.
- [ ] A `user.created` event whose payload fails the zod schema logs an error and returns `200 { received: true }` (no 5xx retry loop for schema drift). Log ONLY `event.type`, `data.id`, and zod issue `path`/`code` — NEVER the zod error object or raw payload (they contain PII).
- [ ] Discord message format mirrors the deploy notification style: `[NEW USER]` prefix, plain-text lines, Vietnamese ASCII ops tone. Every user-controlled field (first/last name, username, email) is sanitized before interpolation: newlines/tabs collapsed to spaces, each field truncated to 64 chars, total content under 1900 chars — a hostile `first_name` like `@everyone` or a fake `[FAILURE]` deploy line must not reach the channel verbatim on its own line.
- [ ] The Discord POST body includes `allowed_mentions: { parse: [] }` so Discord never resolves any `@everyone`/`@here`/role mention from message content.
- [ ] `sendDiscordMessage` never throws: unset URL logs an info skip; fetch rejection logs an error and swallows; a non-2xx response (`!res.ok`, e.g. 401/404 from a revoked webhook URL) logs an error with the status code (never the URL); success logs one info line. The fetch is bounded by `AbortSignal.timeout(5000)`.
- [ ] All new/changed files pass `pnpm --filter @writebuddy/api typecheck` and unit tests pass.

## Architecture

Data flow:

1. Clerk Dashboard POSTs a Svix-signed `user.created` event to `https://api.writebuddy.io.vn/clerk-webhook`.
2. Express (with `rawBody: true`) keeps the raw body on `req.rawBody`.
3. `ClerkWebhookController` reads `@Req() req`, adapts to a web-standard Request (`new Request('http://clerk.local/clerk-webhook', { method: 'POST', headers: new Headers(req.headers), body: req.rawBody })`), and calls the injected verifier with that Request: `verifier(adaptedRequest)`.
4. On success: route by `event.type`; for `user.created`, `safeParse` the payload, sanitize + build the message, `await notificationService.sendDiscordMessage(message)` (never throws), return `200 { received: true }`.
5. `sendDiscordMessage` reads `discord.webhookUrl`; unset → info-log skip; set → `fetch` POST `{ "content": message, "allowed_mentions": { "parse": [] } }` with `AbortSignal.timeout(5000)`; `!res.ok` → error log with status code (no URL); success → one info log line. All failure paths resolve without throwing.

Verification seam: module provider `CLERK_WEBHOOK_VERIFIER` (factory returns a function wrapping `verifyWebhook` with `signingSecret` from `CLERK_WEBHOOK_SECRET`; the factory itself performs the Express→Request adaptation so the controller stays transport-agnostic — or the adapter lives in the controller; either way ONE integration test must cover it). Empty secret → factory returns a verifier that always throws, so the controller fails closed while the app still boots. Unit tests inject a fake verifier. ONE integration test runs the REAL verifier (built with a known test secret) against a payload self-signed via node:crypto (Svix scheme: HMAC-SHA256 over `${id}.${timestamp}.${body}` with the base64-decoded `whsec_` key, headers `svix-id`/`svix-timestamp`/`svix-signature: v1,<base64>`) — this is the only test that catches an adapter call-shape mismatch, plus a tampered-payload variant asserting 401.

Message template (exact, after sanitization):

```
[NEW USER] WriteBuddy co nguoi dung moi dang ky
Email: {primary email | first email | 'khong ro'}
Name: {first + last | username | 'khong ro'}
Clerk ID: {id}
Created: {new Date(created_at * 1000).toISOString()}
```

Sanitization (`sanitizeNewUserField` helper, exported for tests): collapse `\r`/`\n`/`\t` to a single space, trim, truncate to 64 chars with no ellipsis; the final message is hard-capped at 1900 chars (template overhead is ~150).

## Related Code Files

| Action | Path | Change |
|--------|------|--------|
| create | `apps/api/src/config/discord-config.ts` | `registerAs('discord', () => ({ webhookUrl: process.env.DISCORD_WEBHOOK_URL ?? '' }))` mirroring `payment-config.ts`; export `DiscordConfig` type |
| create | `apps/api/src/notification/clerk-user-created.schema.ts` | zod schema: `id: string`, `first_name`/`last_name`/`username: string \| null`, `email_addresses: { id, email_address }[]`, `primary_email_address_id: string \| null`, `created_at: number` |
| create | `apps/api/src/notification/clerk-webhook.controller.ts` | `@Controller('clerk-webhook')`, `@SkipThrottle()`, `@Post()` with `@Req() req`; Express→Fetch-Request adapter (`new Request(url, { method: 'POST', headers: new Headers(req.headers), body: req.rawBody })`); injected `CLERK_WEBHOOK_VERIFIER` + `NotificationService`; exports pure `buildNewUserMessage(user)` and `sanitizeNewUserField(value)` |
| create | `apps/api/src/notification/clerk-webhook.controller.test.ts` | Controller unit tests + self-signed integration test through the real verifier (matrix below) |
| modify | `apps/api/src/notification/notification.service.ts` | Add `sendDiscordMessage(content: string): Promise<void>` (skip on unset URL; `AbortSignal.timeout(5000)`; `!res.ok` → error log with status; swallow+log fetch errors; success info log). File is 145 lines; if the addition pushes it past 200, extract the Discord send into a sibling `discord-sender.ts` per the repo modularization rule |
| modify | `apps/api/src/notification/notification.service.test.ts` | Add `describe('NotificationService.sendDiscordMessage')` — unset URL / success / fetch-failure cases |
| modify | `apps/api/src/notification/notification.module.ts` | Add `ConfigModule.forFeature(discordConfig)`; add `controllers: [ClerkWebhookController]`; register `CLERK_WEBHOOK_VERIFIER` factory provider |
| modify | `apps/api/src/main.ts` | `NestFactory.create(AppModule, { rawBody: true })` |

No `package.json` change. No deletions.

## Implementation Steps

1. Verifier export: RED-TEAM PRE-VERIFIED — `verifyWebhook` is a `function` in `@clerk/backend/webhooks@3.4.13` and takes a Fetch `Request` (see Key Insights). Implement the provider factory as `async (request: Request) => verifyWebhook(request, { signingSecret })` returning `{ type, data }`, with the Express→Request adapter in the controller (`@Req()`). If the adapter path fails at runtime (integration test red for a non-signature reason), fall back to `pnpm --filter @writebuddy/api add svix` and `new Webhook(secret).verify(req.rawBody.toString('utf8'), req.headers)` — same fail-closed contract, Express-native shape.
2. Create `discord-config.ts` per the table above.
3. Add `sendDiscordMessage` to `NotificationService` (constructor gains nothing; read `discord.webhookUrl` per call via `this.configService.get('discord.webhookUrl', '')` so tests can inject a fake ConfigService).
4. Create `clerk-user-created.schema.ts` and `clerk-webhook.controller.ts` (routing logic per Architecture; `@Req()` + adapter before the verifier call; signature failure → `logger.warn` + `throw new UnauthorizedException('Invalid webhook signature')`; schema failure → error log with `event.type` + `data.id` + zod issue codes only).
5. Wire `notification.module.ts`: `forFeature(discordConfig)`, controller, verifier provider (secret via `configService.get('CLERK_WEBHOOK_SECRET', '')` — raw process-env key through ConfigService, consistent with `notification.service.ts:43`).
6. Change `main.ts` to `NestFactory.create(AppModule, { rawBody: true })`.
7. Write the tests (matrix below), colocated in `apps/api/src/notification/`.
8. Conventional commits scoped `feat(api):` on `develop`.

## Todo

- [ ] Verifier factory + Express→Request adapter implemented (svix fallback only if adapter path fails)
- [ ] `discord-config.ts` created
- [ ] `sendDiscordMessage` + service tests
- [ ] `clerk-user-created.schema.ts` + `clerk-webhook.controller.ts` + controller tests (incl. self-signed integration test)
- [ ] `notification.module.ts` wiring
- [ ] `main.ts` rawBody
- [ ] All verification commands green

## Success Criteria

- `pnpm --filter @writebuddy/api test` passes (picks up `src/notification/*.test.ts` automatically), including the self-signed integration test through the real verifier.
- `pnpm --filter @writebuddy/api typecheck` passes; root `pnpm run typecheck` passes.
- Boot the API locally (Mongo running via `docker compose up mongodb -d`), then `curl -i -X POST http://localhost:9001/clerk-webhook -H 'Content-Type: application/json' -d '{}'` returns 401 — proves route + fail-closed path without a real signature (the positive path is proven by the integration test, since a 401 smoke cannot distinguish "reject correctly" from "reject everything").

Unit test matrix:

| Target | Case | Assert |
|--------|------|--------|
| controller | verifier throws | `UnauthorizedException` |
| controller | `event.type !== 'user.created'` | returns `{ received: true }`, no send |
| controller | valid `user.created`, schema ok | `sendDiscordMessage` called once with expected message |
| controller | valid event, schema fails | `{ received: true }`, no send, error logged (type + id + issue codes only — assert the raw payload is NOT in the log call) |
| controller (integration) | REAL verifier + self-signed payload (node:crypto Svix HMAC, known test secret) through the Express→Request adapter | `{ received: true }` + send called — the adapter call-shape gate |
| controller (integration) | REAL verifier + tampered body (signature from other payload) | `UnauthorizedException` |
| `buildNewUserMessage` | primary email set / only secondary / none | email priority chain, `'khong ro'` fallback |
| `buildNewUserMessage` | name variants | `first + last` → `username` → `'khong ro'` |
| `sanitizeNewUserField` | `first_name` contains `\n[FAILURE] fake deploy alert` / `@everyone` / >64 chars | newlines collapsed to spaces (single line), truncated to 64 chars, no raw multi-line spoof survives |
| `sendDiscordMessage` | URL unset | no fetch, info log |
| `sendDiscordMessage` | URL set | POST `{content, allowed_mentions:{parse:[]}}` JSON to URL |
| `sendDiscordMessage` | fetch resolves `!res.ok` (e.g. 404) | resolves without throwing, error logged with status code, URL not logged |
| `sendDiscordMessage` | fetch rejects / times out | resolves without throwing, error logged |

## Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| `verifyWebhook` call-shape mismatch (needs Fetch `Request`, no raw-body precedent in repo) | verified-solved | critical-if-unmitigated | Red-team verified the contract against installed 3.4.13 source; Express→Request adapter is specified; self-signed integration test through the REAL verifier is the gate. Pre-approved `svix` fallback takes Express shapes directly |
| `verifyWebhook` export missing in installed `@clerk/backend` | ruled out | low | Red-team verified export exists (3.4.13) |
| `rawBody: true` regresses existing body parsing | low | medium | Nest only attaches `req.rawBody` for json/urlencoded bodies; `@Body()` consumers and the multer upload path are unaffected. Full API suite + local boot + `curl /health` + one grading smoke in dev before merge. Rollback is the one-line revert in `main.ts` |
| NotificationService grows past 200 lines | medium | low | Extract `discord-sender.ts` sibling if the threshold is crossed |
| Clerk retry storm on 5xx / slow Discord | low | medium | Every handled path returns 200; only signature failure returns 401; `AbortSignal.timeout(5000)` bounds handler time so a slow Discord cannot hang requests past Clerk's retry patience |
| Discord webhook revoked/rotated later | medium | medium | `!res.ok` error-logged with status (not silently swallowed) — operator sees it in API logs/Sentry breadcrumbs |
| Hostile profile fields injected into ops channel | medium | medium | `sanitizeNewUserField` (collapse newlines, 64-char truncation, 1900-char cap) + `allowed_mentions: {parse: []}` in the POST body |
| Signature-bypass attempt floods endpoint | low | low | Svix verify is cheap and reject-only; `@SkipThrottle()` is safe because verification is the real gate |

## Security Considerations

- Public endpoint, but every request must pass Svix signature verification before any processing; unset secret fails closed (401), never open.
- PII limited to email/display name/Clerk id on an internal ops channel — accepted in scope; no essay or grading data.
- Never log `DISCORD_WEBHOOK_URL`, `CLERK_WEBHOOK_SECRET`, or full Svix headers; log user id + event type only.

## Next Steps

- Phase 2 adds env/docs entries and executes the production operator runbook (Clerk endpoint creation, VPS env, test event).
- Rollback for this phase: revert the phase commits on `develop` (no data migration, no schema change; endpoint removal is behavior-neutral for existing users).
