# ANGLE 1 — VPS/Docker baseline & constraints vs Cloudflare Workers

Date: 2026-07-21  
Scope: production stack hiện tại (WriteBuddy monorepo) — evidence-only, không đề xuất implement.

---

## 1. Deploy topology (web vs API vs data)

```text
Client browser
  └─ apps/web (Vite static SPA)  … deploy: manual/static, KHÔNG có GH Actions auto
        │  VITE_API_URL
        ▼
  Caddy (VPS host, 80/443, Let's Encrypt)
    host: api.writebuddy.io.vn
    reverse_proxy → 127.0.0.1:9001
        │
        ▼
  Docker Compose @ /opt/writebuddy
    ├─ api   image: vinhth102/writebuddy-api:latest
    │         bind: 127.0.0.1:9001 only (không public)
    │         depends_on: redis healthy + mongodb healthy
    ├─ redis redis:7-alpine  (no host port; internal network)
    └─ mongodb mongo:7 + volume mongodb_data
```

| Layer | Reality | Evidence |
| --- | --- | --- |
| Web | Static Vite `apps/web/dist/`; no hosting adapter; no auto deploy in API flow | `docs/deployment-guide.md`, runbook “Web app chưa có deploy tự động” |
| API | NestJS long-lived Node container, compose-managed, restart unless-stopped | `apps/api/Dockerfile` `CMD node dist/main.js`; `deploy/vps-docker-compose.yml` |
| Ingress | Caddy host process (không trong compose); SSL auto | `docs/deployment-guide.md` Caddyfile section |
| Data | Redis + Mongo co-located same compose on VPS | `deploy/vps-docker-compose.yml` |
| Public URL | `https://api.writebuddy.io.vn` | runbook + deployment-guide |
| VPS IP | `116.118.9.81` (direct :9001 must fail externally) | deployment-guide smoke checks |
| Image registry | Docker Hub `vinhth102/writebuddy-api` multi-arch amd64+arm64 | `deploy-api.yml` |
| CI path | push `main` (path filter) → test:ci → buildx push → SSH compose pull/up → health poll | `.github/workflows/deploy-api.yml` |

**Web note:** `apps/web/.env.production` still has legacy `VITE_API_URL=https://ielts-writing-ai-grader-api.onrender.com` — production web config may lag live VPS domain; operator concern, not compose concern.

**No WebSocket.** Payment uses **SSE** (`@Sse('orders/:id/stream')`), not WS.

---

## 2. Runtime dependencies

| Dep | Role | Where | Workers-sensitive? |
| --- | --- | --- | --- |
| **MongoDB** (official driver `mongodb@7`) | Primary store: questions, essays, grading_results, quota, orders, subscriptions, feedback, shares… | Compose `mongo:7` or URI; connect-on-boot pool | YES — long-lived TCP pool; cold isolate reconnect cost |
| **Redis** (`ioredis`) | (1) Leaderboard cache (2) Payment pub/sub channels `order:{id}` | Compose `redis:7-alpine`; `REDIS_URL` | YES — TCP + SUBSCRIBE; need Upstash REST/pub-sub redesign |
| **OpenAI** (`openai@5`) | Grading 60s timeout; rewrite; file extract 13s; sample/guide/collocation; onboarding 25s | Env `OPENAI_API_KEY`, optional `OPENAI_BASE_URL`, `OPENAI_MODEL` | YES — wall-clock; Full Test sequential 2× grade |
| **Clerk** (`@clerk/backend`) | JWT `verifyToken`; leaderboard user list hydration | `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY` | LOW — HTTP-friendly if secrets wired |
| **SePay** | QR bank payment + webhook | `SEPAY_*` keys; controllers `payment/webhook/sepay`, `sepay-payment` | MED — webhook OK; long SSE wait not OK |
| **Resend** | Receipt + renewal reminder email | `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | LOW — outbound HTTP |
| **Caddy** | TLS + reverse proxy only | Host, not container | N/A on CF edge (replaced by CF) |
| **Sentry** | Optional `@sentry/node` if `SENTRY_DSN` | main.ts | MED — Node SDK vs Workers SDK |
| **R2/S3** (`@aws-sdk/client-s3`) | **Offline script only** (`remove-youpass-watermarks-batch.ts`); env `R2_*`, `CLOUDFLARE_ACCOUNT_ID` | Not in Nest request path | LOW for runtime API |
| **mammoth** | DOCX extract in-process | file-extraction | MED — bundle/CPU on isolate |
| **@nestjs/schedule** | Cron: expire orders 1/min; subscription lifecycle daily | In-process with API | YES — need Cron Triggers / separate worker |
| **No Bull/queue** | Grading is **synchronous request-scoped** | grading.controller | YES — worse for Workers CPU/duration caps |

Health check only: boot + Mongo ping. **Does not** validate OpenAI/Clerk/Redis/Resend/SePay/file extract.

---

## 3. Process model

### 3.1 NestJS long-lived Node

- Bootstrap: `NestFactory.create` → listen `PORT` (default 9001)
- Global: CORS (explicit origins prod), ThrottlerGuard, Zod + Global exception filters
- Modules: Auth, Database, Grading, WritingQuestions, Submissions, Quota, Payment, Subscription, Notification, Scheduler, Leaderboard, SharedSubmissions, Feedback, …
- Image: multi-stage `node:22-alpine` build → `alpine:3.22` + system `nodejs`; `pnpm deploy --prod --legacy` prune
- Engine: Node `>=22.13` (workspace)

**Workers gap:** full NestJS + Express platform (`@nestjs/platform-express`) assumes long process, middleware, multer, in-memory throttler state, module lifecycle (`OnModuleDestroy` Mongo/Redis quit). Not drop-in on Workers isolate.

### 3.2 Multipart uploads

- `POST /grading/from-file` + `FileInterceptor('file')`
- Limits: **10 MB**, 1 file, in-memory Multer (no disk volume, no bucket for raw upload)
- Extract: image/PDF → OpenAI multimodal (timeout 13s); DOCX → mammoth; truncate 8000 chars → same `gradeEssay`

### 3.3 Grading latency model (sync)

| Path | Behavior | Rough wall-clock |
| --- | --- | --- |
| `POST /grading` | 1× OpenAI grade, timeout **60_000 ms**, maxAttempts **1** | up to ~60s+ |
| `POST /grading/from-file` | extract (+13s) then grade | up to ~70s+ |
| `POST /grading/full-test` | Task1 then Task2 **sequential** `await`; empty → `no_response` no AI; Task2 fail → `partial` keep charge | up to **~120s+** |
| `POST /grading/:id/rewrite` | another model call + persist | tens of seconds |

No job queue. Client waits on HTTP response. Quota reserved before controller; release on error paths.

### 3.4 Long-lived connections

- Payment **SSE** `GET/SSE payment/orders/:id/stream`: Redis subscribe + **16 min** timeout + **30s heartbeat**
- Requires sticky long-lived process + Redis pub/sub fan-in from webhook handler

### 3.5 In-process cron

- `* * * * *` expire pending orders
- `5 0 * * *` downgrade expired subs
- `0 9 * * *` renewal reminders (Resend)
- `30 0 * * *` tier reconcile

Tied to single API process. Multi-replica would double-fire without leader election (today: single container).

### 3.6 CLI / non-HTTP

- Importer, crawler, grading-evals, seed scripts — Nest Commander / tsx. Stay off Workers edge; operator/VPS or CI only.

---

## 4. What “works on VPS” that Workers may struggle with

| VPS capability | Why it works now | Workers friction |
| --- | --- | --- |
| Unlimited-ish request duration (subject to reverse proxy) | Node server holds connection through dual OpenAI calls | Workers request CPU/duration limits; Full Test ~2 min risky |
| Persistent TCP to Mongo + Redis | Boot once, pool reuse | Isolates: connect per isolate / Hyperdrive / external Redis REST |
| Redis SUBSCRIBE + SSE 16 min | Long process + open socket | No classic long SSE; Durable Objects / polling redesign |
| In-memory multipart 10MB | Express multer buffer | Body size limits; FormData APIs differ; CPU for mammoth/PDF |
| Nest Schedule crons | Same process | Must split to Cron Triggers or external scheduler |
| Co-located Redis+Mongo free latency | Docker network | Must use managed Atlas + Upstash/etc.; egress + cold start |
| Full Node APIs (fs package.json version read, Sentry Node) | Alpine node | Workers runtime subset (`nodejs_compat` incomplete for Nest) |
| SSH deploy + compose restart | Stateful host | Different CI (Workers Builds / wrangler); secrets model changes |
| Loopback-only API + host Caddy | Simple threat model | Edge public by default; auth/webhook hardening still needed |
| Single-instance cron safety | One `api` service | Horizontal scale needs redesign either way |
| Rollback via image SHA tag | Docker Hub tags | Workers versioning different; dual-run period needed |

**Not a blocker on VPS but still product debt:** `/health` shallow; no deep smoke; GitHub `environment: production` not enabled; web deploy orphaned.

---

## 5. Inventory env/secrets & CI path

### 5.1 Runtime env (VPS `/opt/writebuddy/.env` — operator-managed)

Documented minimum + code-used keys:

| Key | Source of truth |
| --- | --- |
| `WRITEBUDDY_API_IMAGE` | Compose only |
| `NODE_ENV`, `PORT` | runbook / main.ts |
| `MONGODB_URI`, `MONGODB_DB_NAME`, `MONGODB_TIMEOUT_MS` | database module / env grep |
| `REDIS_URL` | payment + leaderboard |
| `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL` | grading + extract + content gen |
| `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY` | auth + leaderboard |
| `SEPAY_BANK_CODE`, `SEPAY_ACCOUNT_NUMBER`, `SEPAY_API_TOKEN`, `SEPAY_WEBHOOK_KEY` | payment-config |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | payment-config / notification |
| `CORS_ORIGIN` | main.ts (comma-separated) |
| `SENTRY_DSN` | main.ts optional |
| `THROTTLE_TTL`, `THROTTLE_LIMIT` | app.module |
| `DAILY_GRADING_LIMIT`, `PAYWALL_DISABLED` | quota / product flags (code) |
| `APP_VERSION`, `GIT_SHA`, `BUILD_AT` | Dockerfile build-args (image) |
| `R2_*`, `CLOUDFLARE_ACCOUNT_ID` | offline scripts only (not compose docs) |

`apps/api/.env.example` is thinner than live runbook list — live cutover must preserve full VPS set.

### 5.2 GitHub Actions

| Type | Name |
| --- | --- |
| Variable | `DOCKERHUB_USERNAME` (= `vinhth102`) |
| Secrets | `DOCKERHUB_TOKEN`, `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, optional `DISCORD_WEBHOOK_URL` |

Flow:

```text
push main (paths: apps/api, packages, lockfile, turbo…) | workflow_dispatch
  → pnpm install --frozen-lockfile
  → pnpm run test:ci
  → buildx linux/amd64,linux/arm64 → Docker Hub :latest + :sha + buildcache
  → appleboy/ssh-action → /opt/writebuddy
       verify WRITEBUDDY_API_IMAGE == user/writebuddy-api:latest
       docker compose pull api && up -d api
       poll localhost:9001/health until mongo==connected (30×2s)
       docker image prune -f
  → Discord notify (non-blocking)
```

Skip: commit message `[skip ci]`. Concurrency group `deploy-api-production`, no cancel-in-progress.

### 5.3 Web env (separate)

- `VITE_API_URL`, `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_SENTRY_DSN`, `VITE_FB_PIXEL_ID`, `VITE_PAYWALL_DISABLED`
- Not deployed by `deploy-api.yml`

---

## 6. Migration blockers ranked by severity

### P0 — hard stop / rewrite required

1. **NestJS + Express process model**  
   Entire API is Nest modules, guards, interceptors, multer, schedule, event-emitter. Workers need Hono/itty rewrite or Node-on-Containers (not “Workers pure”).  
   Evidence: `main.ts`, `app.module.ts`, Dockerfile CMD.

2. **Synchronous long OpenAI grading (60s) + Full Test sequential (~2×)**  
   Edge isolate duration/CPU caps conflict with product path that holds HTTP open for dual grading.  
   Evidence: `grading-openai-runtime.ts` 60s; `grading.controller.ts` full-test sequential awaits.

3. **Payment SSE + Redis pub/sub (16 min)**  
   Long-lived stream + TCP SUBSCRIBE is anti-pattern for Workers. Needs polling, Durable Objects, or Queue.  
   Evidence: `payment-event.service.ts`, `payment.controller.ts` `@Sse`.

### P1 — architecture split required

4. **Stateful co-located Mongo+Redis in compose**  
   Workers cannot host these. Must extract to Atlas + managed Redis before edge cutover. Latency/auth network redesign.  
   Evidence: `vps-docker-compose.yml` depends_on both.

5. **In-process crons (1/min + daily)**  
   Must move off request workers.  
   Evidence: `scheduler/*.ts`.

6. **Multipart 10MB + mammoth/OpenAI extract in same request**  
   Memory + CPU + duration stack; need R2 direct upload + async job or accept smaller limits.  
   Evidence: `grading.controller.ts` MAX 10MB; `file-extraction.service.ts`.

### P2 — solvable but non-trivial

7. **Mongo connection lifecycle** (`MongoClient.connect` at module boot)  
   Need serverless-friendly driver / Hyperdrive-like pooling strategy.

8. **ioredis TCP**  
   Replace with REST Redis or keep a Node sidecar for payment/leaderboard only (hybrid).

9. **CI/CD path entirely Docker Hub + SSH**  
   Workers migration = new pipeline; dual deploy during transition; secrets move to CF.

10. **Sentry Node / package.json fs reads / nest-commander CLIs**  
    Runtime & ops assumptions differ.

### P3 — product/ops debt (not Workers-specific but amplify risk)

11. Shallow health; no deep smoke for grading/auth/payment.  
12. Web deploy not automated; `.env.production` may point at old Render.  
13. GitHub environment protection not enabled.  
14. Single-instance assumptions (cron, in-memory throttle defaults).

### Ranked recommendation for any CF discussion

| Rank | Option | Fit | Risk |
| --- | --- | --- | --- |
| **1 (default)** | **Keep API on VPS/Docker**; optional CF only for web static + CDN | Matches Nest/Mongo/Redis/SSE/cron; YAGNI | Ops stays VPS |
| **2** | **Hybrid:** CF Workers for public read-ish routes; VPS for grading/payment/SSE | Partial edge win | Two runtimes, CORS, auth duplication |
| **3** | **Cloudflare Containers / full Node on CF** (if product wants CF bill) | Less rewrite than pure Workers | Newer platform; still need external Mongo/Redis; SSE/cron design |
| **4 (avoid near-term)** | **Pure Workers rewrite of Nest API** | Greenfield cost | P0 blockers; months; high regression on grading/quota/payment |

**Brutal take:** Current production value is long-running Nest + sync AI + Redis SSE + compose data plane. Pure Workers is wrong abstraction without async grading queue + payment redesign + framework rewrite. Baseline does not block using CF for **web** static hosting.

---

## 7. Evidence index

| Finding | Path |
| --- | --- |
| Topology / Caddy / VPS IP | `docs/deployment-guide.md`, `docs/docker-hub-vps-deploy-runbook.md` |
| Compose services | `deploy/vps-docker-compose.yml` |
| Image build | `apps/api/Dockerfile` |
| CI deploy | `.github/workflows/deploy-api.yml` |
| Nest bootstrap CORS/Sentry | `apps/api/src/main.ts` |
| Module graph + throttle + schedule | `apps/api/src/app.module.ts` |
| Health mongo-only | `apps/api/src/app.controller.ts` |
| Mongo pool boot | `apps/api/src/database/database.module.ts` |
| Grading 60s | `apps/api/src/grading/grading-openai-runtime.ts` |
| Multipart + full-test sequential | `apps/api/src/grading/grading.controller.ts` |
| File extract 13s / 8k chars | `apps/api/src/grading/file-extraction.service.ts` |
| Redis SSE payment | `apps/api/src/payment/payment-event.service.ts` |
| SePay/Resend config | `apps/api/src/config/payment-config.ts` |
| Crons | `apps/api/src/scheduler/expire-orders.scheduler.ts`, `subscription-lifecycle.scheduler.ts` |
| Clerk auth | `apps/api/src/auth/auth.guard.ts` |
| Leaderboard Redis | `apps/api/src/leaderboard/leaderboard.module.ts` |
| Deps list | `apps/api/src/../package.json` → `apps/api/package.json` |
| Env example | `apps/api/.env.example` |
| Arch constraints “no queue” | `docs/system-architecture.md` |
| Redis local req | `README.md` |

### Trade-off matrix (keep VPS vs pure Workers)

| Dimension | VPS/Docker (current) | Pure CF Workers |
| --- | --- | --- |
| Performance (grading) | Holds long HTTP; OK | Duration/CPU risk P0 |
| Complexity | Known Nest + compose | Full rewrite + async redesign |
| Maintenance | SSH/image/prune ops | Wrangler + external data plane |
| Cost | VPS fixed + Docker Hub | Workers + Atlas + Redis managed + egress |
| Adoption risk | Live path already | High: Nest ecosystem, SSE, cron, multer |
| Arch fit | Matches monorepo API today | Misfit without product async queue |

**Source credibility:** primary = repo runbooks + compose + workflow + source (high). No external CF limit numbers asserted as product truth — operator must re-check current Workers limits if hybrid pursued.

---

## 8. Unresolved questions

1. Production Mongo: still compose `mongo:7` on VPS, or operator already pointed `MONGODB_URI` to Atlas? (docs allow both; compose still ships mongo.)
2. Live web `VITE_API_URL` — is production SPA on `api.writebuddy.io.vn` or still Render legacy URL?
3. Is SePay payment + SSE path live in prod traffic, or paywall still disabled (`PAYWALL_DISABLED` / `VITE_PAYWALL_DISABLED`)?
4. Target of “Cloudflare Workers migration”: pure edge API, hybrid, Containers, or web-only CDN?
5. Acceptable grading UX: keep sync HTTP, or allow async job + poll (unblocks edge)?
6. Multi-instance plans? (cron + Redis pub/sub assumptions change.)
7. Docker Hub public vs private decision still open (runbook gap) — affects pull limits, not Workers directly.

---

Status: DONE  
Summary: Baseline = NestJS Docker API behind Caddy on VPS with co-located Redis+Mongo; sync OpenAI grading (60s, Full Test sequential), multipart 10MB, Redis SSE 16m, in-process crons. Pure Workers blocked P0 by process model + long sync AI + SSE; keep VPS API (or hybrid/Containers) is the ranked fit.  
