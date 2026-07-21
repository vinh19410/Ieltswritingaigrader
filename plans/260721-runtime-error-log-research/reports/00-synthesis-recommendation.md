# Synthesis: Runtime error log system for WriteBuddy

- **Date:** 2026-07-21
- **Lead synthesis** from reports 01 (SaaS free tier), 02 (self-host), 03 (codebase fit/privacy)
- **Priority:** free tier cao; phục vụ bug fix + cải thiện sản phẩm
- **Stack:** NestJS API (VPS Docker+Caddy) + Vite/React (Cloudflare Pages) + MongoDB + Redis; **đã partial Sentry**

---

## 1. Executive recommendation (ranked)

| Rank | Path | When |
|------|------|------|
| **1 — làm ngay** | **Deepen Sentry free (Path A)** | Default. Sunk cost SDK đã có; lỗi logic capture mới là blocker |
| **2 — nếu free quota chật** | **Giữ `@sentry/*`, trỏ DSN → Better Stack** | Free ~**100k exceptions**/mo, Sentry-compatible |
| **3 — logs dài ngày (bổ sung)** | **Axiom Personal** (logs-only) hoặc structured stdout | Không thay error inbox |
| **4 — self-host khi forced** | **GlitchTip trên VPS** (~512 MB, DSN swap) | Hết free SaaS **hoặc** data residency bắt buộc |
| **Tránh** | Highlight.io (EOL), Datadog “free” (không error forever), Sentry self-host 16GB, SigNoz/Uptrace trên VPS nhỏ, GlitchTip hosted 1k events | — |

**One-liner:** Đừng đổi vendor trước khi **fix capture 5xx HttpException + PII scrub + tắt traces free-tier**. Sau đó mới đo quota và quyết Sentry stay vs Better Stack vs GlitchTip.

---

## 2. Cross-report consensus

### Đồng thuận mạnh

1. **Sentry sunk cost** — API `@sentry/node`, web `@sentry/react` v10.55 đã wire → mọi path ưu tiên **Sentry protocol** (Sentry SaaS / Better Stack / GlitchTip).
2. **Error-first, không full APM** — free tier sống bằng error-only; `tracesSampleRate: 0` (hiện 0.1 cả hai app — đốt quota).
3. **Self-host nặng (Sentry SH / SigNoz / Uptrace) không fit VPS nhỏ.**
4. **PII essays / grading / share tokens / payment / auth headers** không được raw sang third-party.
5. **Logs aggregation** là phase 2 (Axiom / Grafana free / OpenObserve / Loki), không blocker day-1 bug-fix.

### Mâu thuẫn / cần reconcile

| Topic | Report A (SaaS) | Report B (self-host) | Report C (fit) | Lead decision |
|-------|-----------------|----------------------|----------------|---------------|
| Primary free error product | Better Stack #1 volume; Sentry #2 | GlitchTip self-host #1 | Deepen Sentry now | **Now = Sentry deepen.** Volume king Better Stack = **escape hatch**. Self-host GlitchTip = **later** |
| Self-host timing | Ops angle only | Deploy GlitchTip if ≥1GB free RAM | Defer C (ops tax + correlated failure) | Agree C: **defer** until quota/legal |
| Free error volume | Sentry 5k vs BS 100k | N/A (unlimited on disk) | Assume free, verify live | Measure after P0 fix; if >~3k steady → evaluate BS |

---

## 3. Current state (critical)

Từ codebase audit (report 03):

| Finding | Impact |
|---------|--------|
| `GlobalExceptionFilter` **chỉ** `Sentry.captureException` khi **không** phải `HttpException` | **P0:** grading/rewrite/file-extract `InternalServerErrorException` (500) **không vào Sentry** |
| `tracesSampleRate: 0.1` API + web | Đốt free spans/transactions |
| API: no `beforeSend`, no release, no requestId, no user context | Debug + privacy risk |
| Web: share-token scrub OK; root errorComponent **không** capture; no `VITE_SENTRY_DSN` in `.env.example` | Client crashes / ops gap |
| Nest Logger stdout only | Không issue grouping; retention = Docker logs |

→ **Vấn đề chính không phải “chưa chọn tool” mà “tool đã chọn nhưng mù path lỗi quan trọng”.**

---

## 4. Free-tier snapshot (official ~2026-07-21)

| Product | Free errors | Free logs | Replay | Nest/React fit | Notes |
|---------|-------------|-----------|--------|----------------|-------|
| **Sentry Developer** | **5k** / 30d | 5GB | 50 | **Đã có code** | 1 seat; email alerts |
| **Better Stack** | **100k** / 90d | 3GB / **3d** | 5k | Sentry SDK compatible | “Personal” ToS chưa verify cho prod SaaS |
| **BugSnag** | 7.5k / **7d** | — | — | Medium rewrite | Retention ngắn |
| **Rollbar** | 5k | — | 1k | Medium | Unlimited users free |
| **GlitchTip hosted** | **1k** | — | — | Sentry SDK | Hosted quá thấp; **self-host** tốt |
| **Axiom Personal** | — (logs) | **500GB**/mo | — | OTel/HTTP | Complement only |
| **Grafana Cloud** | Partial frontend | **50GB** | sessions | OTel | Logs/traces complement |
| **Highlight.io** | — | — | — | — | **EOL 2026-02-28 — do not use** |
| **Datadog** | No free forever useful | paid | paid | Heavy | Reject free path |
| **OpenObserve Cloud** | Trial 14d | Trial | — | OTel | Self-host OK later |

Nguồn chi tiết: `01-free-tier-saas-error-tracking.md`.

---

## 5. Self-host snapshot

| Rank | Option | RAM class | Error UX | Reuse Sentry code |
|------|--------|-----------|----------|-------------------|
| A | **GlitchTip** | ~512 MB | Cao (Sentry-like) | **DSN swap** |
| B | **OpenObserve** | 0.5–2 GB | TB (log search) | No — rewrite |
| C | Loki + Grafana | 1–2 GB | Thấp cho issues | No — complement |
| Avoid | Sentry SH / SigNoz / Uptrace | 4–16 GB+ | Cao | SH yes / others no |

Chi tiết: `02-self-host-near-zero-cost.md`.

---

## 6. Privacy rules (normative)

| Class | Examples | Third-party error tool |
|-------|----------|------------------------|
| S0 Secret | API keys, JWT, webhook Apikey, server DSN | **NEVER** |
| S1 Capability | shareToken paths | **Mask only** (web pattern exists) |
| S2 User content | essay, grading JSON, rewrite, file bytes | **NEVER raw** |
| S3 Financial | SePay bank payload | **NEVER full** — orderCode/status OK |
| S5 Ops safe | route, status, code, feature, release, stack app, token counts | **YES** |
| S6 Identity | Clerk `sub` | Policy: raw **or** HMAC hash — never email |

Existing risk: `onboarding.service.ts` logs `aiText.slice(0, 200)` → treat carefully.

---

## 7. Recommended architecture (free-tier-first)

```text
Browser (@sentry/react)
  error-only, beforeSend=scrub share+PII
  root error capture + optional requestId UI
        │
Nest API (@sentry/node)
  requestId middleware → X-Request-Id
  GlobalExceptionFilter: 5xx (kể cả HttpException) → capture
  beforeSend: strip auth/body; mask share paths
  release = GIT_SHA / APP_VERSION
  tracesSampleRate = 0
  tags: feature=grading|payment|rewrite|share
        │
        ▼
Sentry Issues (free)  ──quota full?──► Better Stack (same SDK)
        │
Container stdout (metric-style Logger) ──later──► Axiom / OpenObserve / Loki
```

**Escape hatches (cùng protocol):**

1. Better Stack DSN — max free exceptions.
2. GlitchTip self-host DSN — data on VPS, ~0.5 GB.

---

## 8. Phased next steps (implementation)

### Phase 0 — Policy (~0.5d)

- [ ] Confirm prod `SENTRY_DSN` / `VITE_SENTRY_DSN` bật chưa
- [ ] Decide Clerk userId raw vs hash on Sentry
- [ ] Optional: short `docs/error-telemetry.md` privacy allowlist

### Phase 1 — P0 fix + free-tier survival (~1d)

- [ ] Capture `HttpException` với `status >= 500` trong `global-exception-filter.ts`
- [ ] `tracesSampleRate: 0` API + web
- [ ] API `beforeSend` scrub (auth, body, share paths)
- [ ] Web: capture in root errorComponent / ErrorBoundary
- [ ] `VITE_SENTRY_DSN` trong web `.env.example`
- [ ] Smoke: force grading 500 → thấy issue trên Sentry

### Phase 2 — Correlation + release (~0.5–1d)

- [ ] `X-Request-Id` middleware + Sentry tag + log line
- [ ] `release` từ `GIT_SHA` / `APP_VERSION` (đã có `/version`)
- [ ] Fingerprint OpenAI / payment storms
- [ ] Client `ignoreErrors` / extension noise

### Phase 3 — Quota decision (data-driven)

- [ ] 2–4 tuần đo events/month sau Phase 1–2
- [ ] If steady **&lt; 50% of 5k** → stay Sentry free
- [ ] If approaching cap → Better Stack DSN (verify personal ToS for prod)
- [ ] If legal data residency → GlitchTip compose on VPS (measure free RAM first)

### Phase 4 — Optional logs

- [ ] Structured JSON error/warn only → Axiom or local rotate
- [ ] Không bật session replay essay editor (S2 + quota)

---

## 9. Success metrics

| Metric | Target |
|--------|--------|
| Grading server 500s visible in issue tracker | ≥ 95% |
| 4xx validation in issue tracker | ~0 |
| Essay / shareToken / Authorization in sampled events | 0 |
| Free error quota steady | &lt; 50%; alert @ 80% |
| Release field on prod events | 100% |
| Support: requestId → issue | &lt; 10 min |

---

## 10. Unresolved questions

1. Prod DSN thực tế đã set? (env live không audit trong research)
2. Better Stack “personal projects” có cho phép WriteBuddy production SaaS?
3. VPS free RAM sau API+Redis(+Mongo compose)? (cần `free -h` / `docker stats` trước GlitchTip)
4. Smoke-test `@sentry/*@10.55` ↔ GlitchTip ingest
5. Policy userId raw vs hash
6. Volume lỗi production thực tế sau khi fix P0 (sẽ tăng — đó là tốt)

---

## 11. Source map (reports)

| Claim family | Primary report |
|--------------|----------------|
| Free tier numbers / ranking SaaS | `01-free-tier-saas-error-tracking.md` |
| Self-host RAM / GlitchTip / reject SH | `02-self-host-near-zero-cost.md` |
| Filter blind spot, privacy, phases | `03-writebuddy-fit-privacy-architecture.md` |

---

```
Status: DONE
Summary: Lead khuyến nghị deepen Sentry free ngay (fix capture HttpException 5xx + scrub + traces=0); Better Stack là escape hatch free 100k; GlitchTip self-host khi forced; không đổi vendor trước khi vá blind spot grading 500.
Concerns/Blockers: Prod DSN chưa verify; Better Stack personal ToS; VPS RAM chưa đo.
```
