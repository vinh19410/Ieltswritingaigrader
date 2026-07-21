# WriteBuddy Runtime Error Logging — FIT + Privacy + Architecture

**Date:** 2026-07-21  
**Researcher:** C (fit/risks)  
**Scope:** Audit integration hiện tại, privacy rules, signal design, free-tier architecture skeleton.  
**Out of scope:** full implementation plan, full APM, vendor pricing deep-dive (khác report).  
**Evidence mode:** read-only codebase + docs.

---

## 1. Current state (evidence)

### 1.1 API Sentry — minimal, partial

| Item | Evidence | Status |
|------|----------|--------|
| SDK | `@sentry/node@^10.55.0` in `apps/api/package.json` | Present |
| Init | `apps/api/src/main.ts` L9–14: `Sentry.init({ dsn, environment, tracesSampleRate: 0.1 })` if `SENTRY_DSN` | Present, thin |
| Capture path | `apps/api/src/global-exception-filter.ts` L40–42: `Sentry.captureException` **chỉ khi `!(exception instanceof HttpException)`** | **Critical gap** |
| Env | `apps/api/.env.example` L11 `SENTRY_DSN=` | Optional, graceful off |
| Deploy | `docs/deployment-guide.md` preserves `SENTRY_DSN` on VPS cutover | Ops-aware |
| Release | `/version` exposes `APP_VERSION` / `BUILD_AT` / `GIT_SHA` (`apps/api/src/app.controller.ts` L31–38) | **Not wired to Sentry** |
| beforeSend / scrub | None on API | Missing |
| User context | Auth sets `request.userId` from Clerk `sub` (`apps/api/src/auth/auth.guard.ts` L38) | **Not set on Sentry scope** |
| requestId | No middleware / header / correlation id found | Missing |

### 1.2 Global filter behavior (bug-fix impact)

`GlobalExceptionFilter` (`apps/api/src/global-exception-filter.ts`):

1. Re-throw `ZodError` → `ZodExceptionFilter` (4xx validation, no Sentry) — OK.
2. `HttpException` (kể cả 500 `InternalServerErrorException`) → map status/body, **không** `captureException`.
3. Non-HTTP unknown → Sentry + `Logger.error`.

**Hệ quả:** hầu hết failure path production **không** vào Sentry:

- Grading OpenAI fail → `throw new InternalServerErrorException(...)` (`grading.service.ts` L120, L131, L139, L150, L177) → HTTP 500, **không Sentry**.
- File extract fail → `InternalServerErrorException` (`file-extraction.service.ts` L85, L127).
- Entry-test / rewrite similar pattern (`onboarding.service.ts`, `grading-rewrite.service.ts`).
- Chỉ “true unhandled” (bug throw bare Error, unexpected non-Http) mới vào Sentry.

`ReleaseReservedQuotaOnErrorFilter` (`grading/release-reserved-quota-on-error.filter.ts`) re-serializes `HttpException` body, **không** log/Sentry.

`ZodExceptionFilter` returns field errors only — correct (noise filter).

### 1.3 Local logging (stdout / Nest Logger)

Nhiều `Logger` / `console.error` trên critical paths:

| Area | Path | What logged |
|------|------|-------------|
| Grading | `grading.service.ts` | attempt count, finishReason, completionTokens, responseChars, schema issues (không full essay body trong message) |
| Rewrite | `grading-rewrite.service.ts` | OpenAI fail, invalid cache |
| File extract | `file-extraction.service.ts` | `ext/mime/size` only via `describeFileForLogs` — good |
| Onboarding | `onboarding.service.ts` L128 | **`aiText.slice(0, 200)`** — AI output fragment |
| Payment | `payment.service.ts` | orderCode + userId on create; orderCode on confirm |
| Writing-questions | `writing-questions.controller.ts` | `console.error` message strings |
| Schedulers | expire/subscription | error messages |
| AI usage | `ai-usage-log.service.ts` | Mongo insert fail warn; **usage docs store `userId` + `error` string** |

Logs hiện: Docker/VPS container stdout. Không có structured log sink / retention policy trong repo.

### 1.4 Web Sentry

| Item | Evidence | Status |
|------|----------|--------|
| SDK | `@sentry/react@^10.55.0` | Present |
| Init | `apps/web/src/main.tsx` L19–28 | DSN = `VITE_SENTRY_DSN`, env = `import.meta.env.MODE`, traces 0.1 |
| Scrub | `beforeSend` → `scrubSharedTokenFromSentryEvent` | Share tokens only |
| Error UI | `routes/__root.tsx` `errorComponent` → `ErrorBoundaryFallback` | UI only, **no `Sentry.captureException`** |
| Sentry React ErrorBoundary / router integration | Not used | Gap |
| User context (Clerk) | Not set | Gap (phase-03 plan intended userId-only) |
| `VITE_SENTRY_DSN` in `.env.example` | **Missing** (only API example has SENTRY) | Ops gap |

Share hygiene solid for analytics: `shared-analytics-hygiene.ts` masks `/shared/` + `/shared-submissions/` paths, breadcrumbs, tags, request URL. Tests in `apps/web/test/auth-return-url-shared.test.ts`.

### 1.5 Payments / auth / sensitive routes

- SePay authenticated webhook: `POST /payment/webhook/sepay` timing-safe `Authorization: Apikey …` (`payment.controller.ts` L81–101), `@SkipThrottle()`.
- Public alias: `POST /sepay-payment` (`sepay-public-webhook.controller.ts`) — **no auth header check in controller**; trusts `PaymentService.handleWebhook` idempotency. Ops/security note (out of logging core) but invalid payloads → 400, unhandled → Global filter.
- Payload fields: bank account, transfer content, referenceCode (`sepay-webhook.schema.ts`) — financial PII-adjacent.
- Clerk: Bearer JWT verified in `AuthGuard`; raw token must never appear in Sentry breadcrumbs/request headers dump.

### 1.6 Deploy topology

- API: Docker Hub → VPS compose, Caddy, loopback bind (`docs/deployment-guide.md`, `docs/docker-hub-vps-deploy-runbook.md`).
- Web: Vite SPA; blog on Cloudflare Pages documented; main web adapter less formalized in architecture (“no web deployment adapter” historical note). Free-tier Sentry DSN still works client-side via build-time `VITE_*`.
- Health: `GET /health` mongo ping — good for uptime probes, not error telemetry.

### 1.7 Intent vs implementation (historical)

`plans/260602-1944-mvp-public-soft-launch/phase-03-error-handling-and-monitoring.md` intended:

- Sentry for 5xx  
- No PII/essay to Sentry  
- Free tier: errors 100%, transactions 10%  
- Web Clerk userId on Sentry  

**Shipped:** skeleton only. Transaction sampling on; 5xx HttpException **not** captured; user context not attached.

---

## 2. Gap list (prioritized)

| P | Gap | Why it hurts bugfix |
|---|-----|----------------------|
| **P0** | `HttpException` 5xx not sent to Sentry | Blind spot on grading/AI/payment-adjacent failures — core product path |
| **P0** | No privacy scrub on API Sentry | Default Node SDK may attach request data (URL, headers, body) depending on integrations — shareToken in path, Auth header risk |
| **P1** | No `release` / `dist` from `GIT_SHA`/`APP_VERSION` | Cannot bisect “which deploy broke grading” |
| **P1** | No request correlation id | Cannot join client report ↔ API log ↔ ai-usage-log row |
| **P1** | Web router errorComponent no explicit capture | Client-only render crashes may miss dashboard if not global handler path |
| **P1** | `tracesSampleRate: 0.1` both apps | Burns free quota on performance, not errors |
| **P2** | No user id (hashed or Clerk sub policy) on events | Hard to answer “one user vs systemic” |
| **P2** | No fingerprint/group rules for OpenAI timeout storms | One provider outage = quota burn |
| **P2** | Payment webhook failures not first-class tagged | Revenue path opaque |
| **P2** | Onboarding logs AI response prefix | Privacy leak to container logs |
| **P3** | Mixed `console.error` vs Nest Logger | Harder to ship structured logs later |
| **P3** | Web `.env.example` missing `VITE_SENTRY_DSN` | Easy misconfig |
| **P3** | No ignoreRules for browser extension noise | Free-tier spam |

---

## 3. Privacy / data classification for logs

### 3.1 Classification

| Class | Examples in WriteBuddy | Log to Sentry? | Log to container stdout? | Store Mongo ops? |
|-------|------------------------|----------------|--------------------------|------------------|
| **S0 Secret** | `OPENAI_API_KEY`, `CLERK_SECRET_KEY`, `SEPAY_*`, `SENTRY_DSN`, `RESEND_API_KEY`, Bearer JWT, webhook Apikey | **NEVER** | **NEVER** | Never |
| **S1 Capability** | `shareToken` in URL/path (`/shared/:token`, `/shared-submissions/:token`) | **Mask only** (existing web scrub) | Mask | Token hash OK for DB ownership, not third-party |
| **S2 User content** | essay `content`, question text in request, grading JSON (criteria, errors with quotes), rewrite full essay, file buffers/base64 | **NEVER raw** | Avoid; prefer metrics only | Yes (product DB — intentional) |
| **S3 Financial** | SePay accountNumber, transfer content, amounts, bank gateway | **NEVER full payload** | Minimal: orderCode + status | Yes in `orders`/`transactions` |
| **S4 PII** | email (Resend/Clerk), display name for comments | Prefer not in Sentry | Avoid | As product needs |
| **S5 Ops safe** | route template, HTTP status, error code, model name, latencyMs, finishReason, token counts, orderCode, submissionId ObjectId, environment, release, stack of **app** frames | **YES — preferred** | YES | Optional |
| **S6 Identity** | Clerk `userId` (`sub`) | Policy: raw OR hmac-hash; never email | Same | Already in domain tables |

### 3.2 Code paths that must never ship raw to third-party error tools

1. **Essay body** — `GradingService.gradeEssay` inserts `essay.content` (`grading.service.ts` L51–60); prompt builder embeds content. Stack/extra must not include request body.
2. **Full grading payload** — `grading_results` insert L199–216 (bands, errors, paragraphFeedback, vocabulary…).
3. **Share tokens** — controller params `shareToken` (`shared-submissions.controller.ts`); web paths `/shared/$shareToken`. Scrub exists web-only.
4. **Auth headers** — `Authorization: Bearer …` (`auth.guard.ts`).
5. **Payment secrets + bank payload** — webhook auth + `sepayWebhookSchema` fields.
6. **File bytes** — Multer buffer / base64 in extract path (`file-extraction.service.ts` L91–118). Logs correctly use `describeFileForLogs` (ext/mime/size only).
7. **DSN** — client `VITE_SENTRY_DSN` is public by design (browser); server DSN stays server-only.

### 3.3 Existing good privacy patterns (keep)

- Feedback API allowlists context: path/locale/appVersion only — strips query/hash (`feedback.service.ts` L40–52).
- File log descriptor omits filename/originalname content (`file-extraction.service.ts` L139–141).
- Shared analytics + Sentry scrub (`shared-analytics-hygiene.ts`).
- Grading eval report explicitly omits full essay (`write-grading-eval-report.ts` comment).
- User-facing 500 message sanitized: “An unexpected error occurred” for non-Http 5xx (`global-exception-filter.ts` L45–47).

### 3.4 Existing risk patterns (fix when deepening logs)

- `onboarding.service.ts` L128 logs first 200 chars of AI text → treat as S2 if content can echo essay.
- `payment.service.ts` logs `userId` + `orderCode` — acceptable ops; do not escalate full SePay body to Sentry.
- `ai-usage-log` stores `error: err.message` + `userId` in Mongo — fine internal; do not mirror raw provider responses to Sentry extras.
- Nest `Logger.error(..., err)` may serialize Error with request context in some middleware stacks — review when enabling auto request data.

### 3.5 Privacy rules (normative for implementation)

1. **Error-only to Sentry** free-tier-first; `tracesSampleRate: 0` until paid.
2. **beforeSend (API + Web):** strip `Authorization`, cookies, `Apikey`; mask share token paths; drop body; drop `extra` keys matching essay/content/prompt/messages.
3. **Allowlist tags:** `route`, `status`, `code`, `feature` (`grading|payment|rewrite|auth|share`), `release`, `environment`.
4. **userId:** attach Clerk `sub` only if org policy accepts; else `hmac(sub, server_salt)` as tag `user_hash`. Never email.
5. **Never** attach OpenAI request/response content or grading JSON to Sentry.
6. **Container logs:** keep metric-style messages (finishReason, token counts); ban essay dumps.

---

## 4. Useful error signal design (minimum fields)

| Field | Source | Purpose |
|-------|--------|---------|
| `message` / exception type | Error | Primary grouping |
| `stack` (app frames) | Error | Code location |
| `environment` | `NODE_ENV` / Vite `MODE` | prod vs dev noise |
| `release` | `GIT_SHA` or `APP_VERSION` | deploy bisect (`/version` already has hooks) |
| `transaction` / route template | Nest route / TanStack path template | e.g. `POST /grading`, `/shared/:shareToken` |
| `http.status` | filter | 500 vs 503 vs 401 |
| `error.code` | app body `code` if any | product taxonomy |
| `request_id` | generate middleware, return header `X-Request-Id` | join client↔server |
| `feature` tag | set in catch sites | grading / payment / share |
| `openai_status` / `finishReason` | grading catch | provider vs app bug |
| `user` or `user_hash` | AuthGuard | impact radius |
| `submissionId` / `orderCode` | when safe ids | support lookup without content |

**Do not need (free tier):** full distributed traces, session replay of essay editor, profiling.

---

## 5. Architecture options A / B / C

### Path A — Deepen existing Sentry (error-only + scrub + sampling + releases)

**What:** Fix capture gaps; privacy beforeSend both sides; `tracesSampleRate: 0`; set `release`; fingerprint OpenAI storms; wire web ErrorBoundary; optional user hash.

| Dimension | Score | Notes |
|-----------|-------|-------|
| Fit with sunk cost | ★★★★★ | SDK already in api+web |
| Time to value | ★★★★★ | Days not weeks |
| Free-tier fit | ★★★★☆ | Needs hard error-only + ignore spam |
| Privacy control | ★★★★☆ | beforeSend + deny lists |
| Long-term cost | ★★★☆☆ | Vendor lock / paid when scale |
| Ops complexity | ★★★★★ | No new infra on VPS |
| Adoption risk | Low | Mature `@sentry/*@10` already pinned |

**Trade-offs:** still SaaS quota; less flexible log query than Loki; browser DSN public (expected).

### Path B — Hybrid: Sentry errors + cheap log sink

**What:** Sentry = exception dashboard/alerts. Structured JSON logs (pino/winston) → stdout → optional cheap sink (Better Stack free, Axiom free, or VPS file + `docker logs`).

| Dimension | Score | Notes |
|-----------|-------|-------|
| Fit | ★★★★☆ | Matches current Logger sprawl |
| Time to value | ★★★☆☆ | Need log schema + ship config |
| Free-tier | ★★★★☆ | Split volume: Sentry events vs log lines |
| Privacy | ★★★★☆ | Dual pipelines need dual scrub |
| Ops | ★★★☆☆ | Another vendor or disk retention |
| Risk | Medium | Drift between two systems |

**When better:** need payment webhook audit trails / high-volume warn logs without burning Sentry.

### Path C — Self-host GlitchTip or Loki later

**What:** GlitchTip (Sentry-compatible) or Grafana Loki on VPS.

| Dimension | Score | Notes |
|-----------|-------|-------|
| Fit | ★★☆☆☆ | VPS already host API — capacity/ops tax |
| Time to value | ★☆☆☆☆ | Infra + auth + backups |
| Free-tier | ★★★★★ | Own hardware cost only |
| Privacy | ★★★★★ | Data stays on VPS |
| Ops | ★☆☆☆☆ | You own uptime of monitoring |
| Risk | Medium-high | Abandonment/maintenance; GlitchTip feature lag |

**When better:** legal “data stays VN/VPS” hard requirement or Sentry paid ceiling hit.

### Trade-off matrix (summary)

| Criterion | A Sentry deepen | B Hybrid | C Self-host |
|-----------|-----------------|----------|-------------|
| Leverages existing code | Best | Good | Waste rework |
| Free-tier now | Good if error-only | Good | Best cost, worst ops |
| Privacy for essays | Good with scrub | Good | Best residency |
| Bug-fix UX | Best (issues UI) | Good | Variable |
| YAGNI / KISS | **Best** | Extra | Overkill now |

---

## 6. Recommendation (free-tier-first)

### Ranked choice

1. **Path A (recommended now)** — deepen Sentry, error-only, privacy scrub, release tags, fix P0 capture.  
2. **Path B (phase later)** — only if stdout volume or payment audit needs queryable logs beyond Sentry issues.  
3. **Path C (defer)** — only if quota/legal forces exit from SaaS.

### Rationale (tied to sunk cost + product)

- Both apps already ship `@sentry/node` / `@sentry/react` and env hooks; soft-launch plan already selected Sentry free tier.
- Core blind spot is **logic bug in filter**, not missing vendor.
- Sensitive data (essays, grading JSON, share tokens, payments) demands **scrubbing**, not new platform.
- Free tier survival = **stop performance transactions**, capture **true 5xx**, **fingerprint** provider outages, **ignore** bot/extension noise.
- Self-host monitoring on same small VPS as API increases correlated failure risk (API down + monitor down).

### Non-goals (explicit)

- Full APM / 10% transaction traces on free tier.
- Session Replay of essay editor (S2 content risk + quota).
- Shipping essay/grading payloads to any third party “for better debug”.
- Replacing Nest Logger everywhere in one pass.

### Target capture policy

| Event class | Capture? |
|-------------|----------|
| Unhandled / programming errors | Yes 100% |
| `HttpException` status ≥ 500 | Yes 100% (after fix) |
| OpenAI/provider 5xx after retries | Yes, fingerprint by feature+provider status |
| Zod / 400 validation | No |
| 401/403 auth | No (or sample 1%) |
| 429 throttle/quota | No (product metric, not error) |
| Client network flaky / AbortError | Ignore or sample low |
| Browser extension errors | ignoreErrors / denyUrls |

---

## 7. Implementation checklist outline (phases, not full plan)

### Phase 0 — Policy (0.5d)

- [ ] Write privacy allow/deny list into `docs/code-standards.md` or short `docs/error-telemetry.md`.
- [ ] Decide userId raw vs hash for Sentry.
- [ ] Confirm free-tier project (separate prod/dev DSN if possible).

### Phase 1 — P0 capture + quota safety (1d)

- [ ] API: capture `status >= 500` including `HttpException`; keep 4xx quiet.
- [ ] Set `tracesSampleRate: 0` (both apps) free-tier.
- [ ] API `beforeSend`: strip auth headers, bodies, mask share paths (reuse web mask logic or shared package later).
- [ ] Web: `Sentry.captureException` in root `errorComponent` (or `Sentry.ErrorBoundary`).
- [ ] Web: expand scrub if needed; keep share token tests green.
- [ ] Add `VITE_SENTRY_DSN` to web `.env.example`.

### Phase 2 — Correlation + release (0.5–1d)

- [ ] Middleware: generate `X-Request-Id`; tag Sentry + log line.
- [ ] `release: process.env.GIT_SHA ?? APP_VERSION` from existing version env pattern.
- [ ] Optional: pass requestId to web error UI (“mã lỗi”) for support.

### Phase 3 — Feature tags + storm control (0.5–1d)

- [ ] Explicit `Sentry.captureException` with tags at grading/rewrite/payment final failure (in addition to filter) — structured context **without** essay.
- [ ] Fingerprint rules: e.g. `['openai', feature, status]`.
- [ ] Client `ignoreErrors` / `denyUrls` for extensions.
- [ ] Alert: only new issues + spike on `feature:payment` / `feature:grading`.

### Phase 4 — Optional Path B (later)

- [ ] Structured logger (JSON) for warn/error with same scrub rules.
- [ ] Ship container logs if support needs orderCode search without Sentry.

### Phase 5 — Path C trigger criteria (not now)

- [ ] Sentry paid forced **and** budget rejects → evaluate GlitchTip.
- [ ] Or legal data residency hard requirement.

### Success metrics (“good” bugfix)

| Metric | Target |
|--------|--------|
| Time-to-detect production 500 | < 5 min via Sentry alert |
| Grading failure visibility | ≥ 95% of server-side grading 500s appear as issues |
| False noise | 4xx validation not in Sentry |
| Privacy incidents | 0 essay/shareToken/auth header in Sentry event samples (manual audit) |
| Free-tier headroom | < 50% monthly error quota in steady state; alert at 80% |
| Release attribution | Every prod event has non-empty `release` |
| Support join | User can give requestId/error id → engineer finds issue in < 10 min |
| Payment path | Failed webhook handling (5xx) creates tagged issue within 5 min |

---

## 8. Free-tier operational risks & mitigations

| Risk | Mechanism | Mitigation |
|------|-----------|------------|
| Quota burn — OpenAI outage | Hundreds identical 500s | Fingerprint; rate-limit capture per fingerprint; still log once locally |
| Quota burn — bots hitting API | Random 500/404 storms | No 4xx capture; edge rate limits (Caddy/throttle already) |
| Quota burn — client spam | React Strict noise, extensions, network | ignoreErrors; sample client if needed; error-only |
| Transaction sampling | Current `0.1` traces | Set **0** free-tier |
| Retry amplification | Grading retries then 500 | Capture **once** at final throw, not each attempt |
| Webhook retries (SePay) | Same failure N times | Fingerprint `payment-webhook` + status |
| Dev DSN shared with prod | Local errors pollute | Separate DSN / environment filter |
| Scrub regression | New breadcrumb fields | Tests like share-token scrub; periodic sample review |

Historical free-tier note in phase-03: “5k events/month” — treat as planning number; verify current Sentry plan limits at implement time (not re-researched here).

---

## 9. Architectural skeleton (Path A)

```
Browser (Vite)
  Sentry.init(error-only, beforeSend=scrubShare+stripPII)
  Router errorComponent → captureException + friendly UI + requestId
        │
        ▼
Nest API
  requestId middleware → res header X-Request-Id
  AuthGuard → optional Sentry setUser({ id: sub|hash })
  GlobalExceptionFilter:
    4xx → respond only
    5xx → captureException(tags) + Logger.error(safe fields) + respond
  Feature services (grading/payment):
    Logger + optional capture with tags {feature, provider}
    NEVER attach essay/grading JSON/webhook body
  ai-usage-log (Mongo) stays internal cost/debug ledger
        │
        ▼
Sentry Issues (alerts)     Container stdout (ops SSH / later Path B)
```

---

## 10. Unresolved questions

1. Prod `SENTRY_DSN` / `VITE_SENTRY_DSN` currently set on VPS & web host? (repo only has empty example — live env not audited).
2. Org policy: attach raw Clerk `userId` to Sentry vs hash-only?
3. Current Sentry plan actual event quota 2026 (phase-03 assumed 5k — may be outdated)?
4. Main web host (CF Pages vs other) — affects source map upload path for readable stacks.
5. `POST /sepay-payment` unauthenticated controller: intentional dual endpoint or security debt? Affects whether webhook abuse can spam error volume.
6. Need user-visible error reference id in `ErrorBoundaryFallback` UI (i18n) for support?

---

## 11. Limitations of this research

- No live Sentry project settings / quota dashboard inspected.
- No runtime verification of default `@sentry/node@10` request-body attachment behavior against this Nest bootstrap (no `Sentry.setupNestErrorHandler` usage observed — auto integrations may still apply).
- No load-test estimate of events/month under real VN traffic.
- Path C cost/ops sizing on current VPS not measured.
- Did not re-audit every `Logger.*` call for accidental content interpolation beyond high-traffic modules.

---

```
Status: DONE
Summary: Sentry đã gắn 2 app nhưng capture API gần như mù với HttpException 500 (grading path); privacy scrub mới có share-token phía web. Khuyến nghị Path A: deepen Sentry error-only + scrub + release + requestId, không self-host lúc này.
Concerns/Blockers: Cần confirm DSN prod đang bật; policy userId raw vs hash; quota Sentry thực tế 2026.
```
