# ANGLE 2 — Cloudflare migration paths for WriteBuddy

**Date:** 2026-07-21  
**Scope:** Vite SPA + NestJS API + MongoDB + Redis + long OpenAI grading  
**Sources:** repo (`README`, `docs/deployment-guide.md`, `docs/system-architecture.md`, `apps/api`, `apps/web`), Cloudflare official docs 2025–2026 (Workers limits, Containers, Hyperdrive, Static Assets, Workflows/Queues)

---

## Executive recommendation

**Rank #1 (do this):** Hybrid — Web → Cloudflare Workers Static Assets; API giữ NestJS trên VPS (hoặc Atlas + managed Redis); DNS/CDN qua CF.  
**Rank #2:** Lift NestJS vào **Cloudflare Containers** + data external (MongoDB Atlas + Upstash/Redis managed).  
**Rank #3 (only if long-term edge bet):** Rewrite API sang Hono/Workers-native + Queues/Workflows — **không** lift NestJS nguyên xi.

**Không khuyến nghị:** NestJS + Express + ioredis + MongoClient process-long-lived chạy trực tiếp trên workerd Workers. Feasibility thấp, rewrite gần như full.

---

## 1. Feasibility matrix

| Component | Current (repo) | CF fit | Verdict |
|---|---|---|---|
| **Web (Vite SPA)** | `apps/web` → `dist/`; đã có `apps/web/wrangler.toml` (`assets.directory=dist`, `not_found_handling=single-page-application`) | **Workers Static Assets** (prefer over legacy Pages for new work) | ✅ **Ready** — 1–3 ngày |
| **API (NestJS)** | Express platform (`@nestjs/platform-express`), DI, filters, throttler, multipart multer, ~15k LOC `apps/api/src` | Pure Workers: Express/Nest lifecycle, process sockets, multer stream, long Redis sub **không** map sạch. **Containers** = full Node Linux VM | ❌ Workers native · ✅ Containers / keep VPS |
| **MongoDB** | Native `mongodb` driver, process-scoped `MongoClient` in `DatabaseModule`; compose `mongo:7` on VPS | **Hyperdrive = Postgres/MySQL only** — **không** Mongo. Workers TCP via `nodejs_compat` possible nhưng pool/cold-start/latency kém. Atlas external từ Container/VPS OK | ⚠️ External only · ❌ D1/Hyperdrive substitute |
| **Redis** | `ioredis`: payment pub/sub + leaderboard cache (`PaymentEventService`, `LeaderboardCacheService`) | No first-party Redis binding. **Upstash Redis REST** (Workers) hoặc TCP Redis từ Container/VPS. KV ≈ cache only, **không** pub/sub | ⚠️ Replace or keep external |
| **OpenAI grading** | Sync HTTP; `GRADING_OPENAI_TIMEOUT_MS=60_000`; Full Test sequential T1→T2; rewrite lazy; file extract 13s OpenAI | Workers: **CPU** default 30s (paid up to 5 min); **wall-clock HTTP unlimited** khi client còn connect; wait I/O **không** tính CPU. 60s OpenAI wait OK về CPU, nhưng concurrent long req + isolate model khác Nest process. Better: Queues/Workflows async | ✅ I/O-wait OK · ⚠️ pattern sync long-request fragile |
| **Webhooks (SePay)** | Nest controllers + auth key; need stable public URL | CF Workers/Containers + custom domain fine. Tunnel optional nếu origin VPS | ✅ Easy |
| **Payment SSE** | `@Sse('orders/:id/stream')` up to **16 min**, Redis subscribe, 30s heartbeat | Workers wall-clock no hard limit while connected; **runtime deploy grace ~30s** can kill long inflight. Containers/VPS safer for 16-min SSE. Alt: DO WebSocket hibernation / short-poll | ⚠️ Risky on pure Workers · ✅ Container/VPS |
| **Cron schedulers** | `@nestjs/schedule`: expire orders `* * * * *`; subscription lifecycle daily | Workers **Cron Triggers** (15 min duration cap). Nest `@Cron` inside Container/VPS process works | ✅ CF Cron or keep Nest cron |
| **CLI importers / crawlers / eval** | `nest-commander` (`cli.ts`), offline grading-evals | **Stay local/CI** — không deploy lên edge | ✅ Out of scope CF |
| **Multipart file grading** | In-memory multer max **10MB**; mammoth DOCX; OpenAI vision PDF/image; no R2 today | Workers body size limits + memory 128MB; Containers easier. R2 optional later (raw uploads currently **not** persisted) | ⚠️ Workers tight · ✅ Container/VPS |
| **Clerk / Resend / Sentry** | HTTP SDKs | Works everywhere | ✅ |

---

## 2. Recommended CF architectures (ranked)

### Option A — Hybrid edge web + keep Nest API (RECOMMENDED)

**Components**

| Layer | Product |
|---|---|
| Web | Workers Static Assets (`apps/web/wrangler.toml` already SPA-ready) |
| DNS/CDN/WAF | Cloudflare zone for `writebuddy.io.vn` / app host |
| API | Current NestJS Docker on VPS (`api.writebuddy.io.vn` via Caddy) **or** origin behind CF proxy |
| Mongo | Keep compose Mongo **or** migrate to **MongoDB Atlas** (recommended if leaving single-VPS risk) |
| Redis | Keep compose Redis **or** Upstash/Redis Cloud |
| CI | Existing GH Actions Docker Hub → VPS for API; new `wrangler deploy` for web |
| CLI | Unchanged local/CI |

**Why #1**

- Web path almost free + global; SPA already configured.
- Zero Nest rewrite; grading 60s+, Full Test, SSE 16m, multer, cron, ioredis **giữ nguyên**.
- YAGNI: product still maturing; full edge rewrite = opportunity cost vs features.

**Trade-offs**

| Dimension | Score |
|---|---|
| Effort | ⭐ (1–2 wks solo) |
| Risk | Low |
| Ops | Still own VPS for API/data (or only data managed) |
| Latency VN | API still regional (VPS VN IP `116.118.x` — good for VN users) |
| Cost | CF free/paid Workers cheap; VPS fixed |

---

### Option B — NestJS on Cloudflare Containers + external data

**Components**

| Layer | Product |
|---|---|
| Web | Workers Static Assets |
| API ingress | Worker routes `fetch` → Container (`@cloudflare/containers`, `defaultPort=9001`) |
| API runtime | **Reuse `apps/api/Dockerfile`** (Node 22 image) as CF Container image |
| Instance | Start `basic` (1 GiB) or `standard-1` (4 GiB) — Nest+Mongo driver+OpenAI concurrent needs ≥1 GiB |
| Mongo | **MongoDB Atlas** (Container disk ephemeral; do **not** run Mongo inside Container) |
| Redis | Upstash/Redis Cloud (pub/sub + cache) |
| Cron | Nest `@Cron` inside always-warm container **or** Workers Cron → HTTP to container |
| Secrets | CF secrets / Container `envVars` |
| CLI | Still local |

**Why #2**

- Closest true “migrate to CF” without rewrite Nest.
- Full Node: Express, multer, ioredis TCP, MongoClient, mammoth, nest lifecycle OK.
- Long OpenAI + SSE wall time OK inside container process.
- Billing: active GiB-s / vCPU-s while running; `sleepAfter` (e.g. 10m) stops idle cost — **cold start minutes** first boot (CF docs: first deploy/provision can take minutes).

**Trade-offs**

| Dimension | Score |
|---|---|
| Effort | Medium (2–4 wks) |
| Risk | Medium — product young (Containers GA-ish maturity 2025–26); cold start + max_instances ops |
| Nest code change | Minimal (health/port/env) |
| Cost | Can exceed VPS if containers never sleep or always-on multi-instance |
| Data locality | Atlas region pick critical for VN latency |

**Adoption risk:** Containers still newer than Workers; local dev needs Docker; image registry size limits (50 GB account image storage); concurrent instance account limits high enough for WriteBuddy scale.

---

### Option C — Workers-native rewrite (Hono / itty-router) + async grading

**Components**

| Layer | Product |
|---|---|
| Web | Workers Static Assets |
| API | Hono (or similar) on Workers + `nodejs_compat` |
| Auth | Clerk JWT verify (edge-friendly) |
| Data | MongoDB Atlas Data API **or** TCP driver + careful per-request clients; **or** long-term Postgres+Hyperdrive (schema rewrite) |
| Cache | Workers KV (leaderboard stale cache) / Upstash Redis REST |
| Payment events | **Durable Objects** (per-order) or Queue + client poll; drop Redis pub/sub SSE |
| Grading | **Queues** consumer or **Workflows** steps (grade → persist → notify); client polls `submissionId` |
| Files | R2 optional; extract in Queue consumer |
| Cron | Workers Cron Triggers |
| Email | Resend HTTP |

**Why #3 only**

- Aligns long-term with CF platform (KV, DO, Queues, Workflows).
- Forces redesign of **sync grading UX**, payment SSE, Nest module graph.
- ~15k LOC + contracts + tests → multi-month solo.

**Trade-offs**

| Dimension | Score |
|---|---|
| Effort | High (8–16 wks solo realistic) |
| Risk | High rewrite bugs (quota, payment, grading contracts) |
| Perf edge | Best global TTFB for API (if Mongo latency solved) |
| Nest investment | Mostly discarded |

---

## 3. NestJS portability assessment

### Lift-and-shift to pure Workers?

| Nest / Node surface | Workers reality |
|---|---|
| `@nestjs/platform-express` + `NestFactory.create` listen | No classic Node HTTP server; need custom adapter (unofficial, incomplete) |
| `reflect-metadata` DI, module graph | Bundle size + bootstrap per isolate cold start painful |
| `multer` / `FileInterceptor` | Node stream/multipart partial under `nodejs_compat`; fragile |
| `ioredis` long-lived pub/sub | TCP possible with net; **connection-per-isolate** anti-pattern; no shared process bus |
| Process-scoped `MongoClient` | Isolates recycle; connection storms; Hyperdrive **N/A** for Mongo |
| `@nestjs/schedule` | Process cron dies with isolate → use Cron Triggers |
| `nest-commander` CLI | Separate entry — keep offline |
| Sentry Node / some AWS SDK | Partial |

**Verdict:** **Not lift-and-shift.** Nest on Workers = rewrite in Nest clothing.

### Lift-and-shift to Containers?

**Yes, practical.** Same Docker model as VPS. Worker thin proxy:

```text
Client → Worker (route/auth edge optional) → Container:9001 NestJS
Container → Atlas Mongo / external Redis / OpenAI / Clerk / Resend
```

Keep `apps/api` code path. Change ops (wrangler containers, secrets, no local mongo volume).

### Rewrite target if Option C

Prefer **Hono + Zod contracts** (reuse `@writebuddy/contracts`) over fighting Nest on workerd. Keep domain services pure TypeScript; drop Nest DI for modules-as-files.

---

## 4. Mapping current services → CF products

| WriteBuddy service | Today | CF mapping |
|---|---|---|
| `apps/web` SPA | Manual static / no prod adapter | **Workers Static Assets** (existing wrangler) |
| Nest API HTTP | VPS Docker + Caddy | VPS (A) · **Containers** (B) · Hono Workers (C) |
| `GET /health` | Express | Same / Worker health |
| Grading `POST /grading` (+ full-test, rewrite) | Sync OpenAI 60s | Sync on VPS/Container · **Queue/Workflow** on Workers |
| File extract | Memory + mammoth + OpenAI | Same on Container · Queue + R2 on Workers |
| Mongo collections (questions, submissions, quota, payment…) | Mongo on VPS / Atlas | **Atlas** (all options); never D1 1:1 |
| Redis leaderboard cache | ioredis GET/SET + stale | Upstash · **KV** (eventual, no multi-key pipeline parity) |
| Redis payment pub/sub + SSE | ioredis + Nest `@Sse` 16m | Keep Redis (A/B) · **DO** / poll (C) |
| SePay webhook | Nest public controller | Worker route or Container URL |
| Clerk auth | `@clerk/backend` | Same HTTP |
| Resend email | SDK | Same |
| Cron expire orders / subscription | Nest Schedule | Nest in process · **Cron Triggers** |
| Importer / crawler / eval CLI | nest-commander | GitHub Actions / laptop only |
| S3 client dep | `@aws-sdk/client-s3` in package.json | **R2** S3-compatible if used later |
| Observability | Sentry | Sentry + Workers Logs/Traces |

**Non-fits (do not force)**

- **Hyperdrive** — no Mongo path.
- **D1** — relational SQLite; schema + query rewrite; not Mongo drop-in.
- **Workers AI** — not a substitute for current OpenAI grading quality/prompts.
- **Pages Functions** — CF pushing **Workers Static Assets** for new SPA; Pages still works but migration guide favors Workers.

---

## 5. Migration phases (solo / small team effort)

### Path A (recommended) — ~1–2 weeks

| Phase | Work | Effort |
|---|---|---|
| A0 | Verify `pnpm --filter @writebuddy/web build` + `wrangler deploy` from `apps/web` | 0.5 d |
| A1 | CF DNS for app host; SPA env (`VITE_*` API URL → `api.writebuddy.io.vn`) | 1 d |
| A2 | CORS / Clerk allowed origins update | 0.5 d |
| A3 | Optional: proxy API hostname through CF (orange cloud) for WAF/DDoS; keep origin VPS | 1 d |
| A4 | Optional: Mongo Atlas + managed Redis, shrink VPS to API-only | 2–4 d |
| A5 | GH Action web deploy; docs update | 1 d |

**API code change:** near zero.

### Path B — Containers — ~2–4 weeks

| Phase | Work | Effort |
|---|---|---|
| B0 | Atlas + Upstash; local compose still for dev | 2–3 d |
| B1 | Wrangler container binding on API image; Worker proxy | 2–3 d |
| B2 | Secrets, health, cold-start (`sleepAfter`, min instances strategy) | 2 d |
| B3 | SSE + grading soak tests; SePay webhook URL cutover | 2–3 d |
| B4 | Dual-run VPS ↔ CF; cut DNS; retire compose mongo/redis on VPS | 3–5 d |
| B5 | Cron verify; rollback runbook | 1–2 d |

### Path C — Workers rewrite — ~8–16 weeks

| Phase | Work | Effort |
|---|---|---|
| C1 | Spike: Hono + Clerk + Mongo read path | 1–2 w |
| C2 | Quota + submissions + grading async | 2–4 w |
| C3 | Payment + webhook + replace SSE | 1–2 w |
| C4 | Leaderboard cache, tracking, share, feedback parity | 2–3 w |
| C5 | Load/prod cutover + kill Nest | 1–2 w |

---

## 6. Pros / cons vs current VPS

Current baseline: private VPS `116.118.9.81`, Caddy → `127.0.0.1:9001`, compose API+Redis+Mongo, GH Actions → Docker Hub → `docker compose up api`.

| | Stay VPS (status quo + web on CF) | Full CF Containers (B) | Full Workers rewrite (C) |
|---|---|---|---|
| **Ops burden** | SSH, disk, updates, single AZ | Less OS; new CF container mental model | Least OS; most app complexity |
| **VN latency** | Strong if VPS VN | Depends Atlas region + CF container placement | Edge CPU good; **Mongo RTT** dominates |
| **Long AI calls** | Proven | Proven (full Node) | Need async redesign for reliability |
| **SSE 16m payment** | Proven | OK | Redesign recommended |
| **Cost predictability** | Fixed VPS | Variable container-seconds | Workers cheap until volume; data external bills |
| **Scale spike** | Manual | `max_instances` + cold start | Auto isolates |
| **Vendor lock** | Low | Medium CF | High CF primitives |
| **Team skill** | Already shipping | Docker + wrangler | Edge patterns + rewrite |
| **Risk to revenue path** | Lowest | Medium | Highest |

**Brutal summary:** VPS already fits Nest + Mongo + Redis + long grading. CF win today is **web edge + CDN/WAF**, not forcing Nest onto workerd. Containers are the only honest Nest-on-CF path; rewrite only if strategic bet on CF platform for 12+ months.

---

## 7. Constraints that matter (cite-level)

1. **Workers CPU:** Free 10 ms; Paid default 30 s, max **5 min** (`limits.cpu_ms` up to 300_000). Waiting on OpenAI **does not** consume CPU — good for grading I/O. Source: Workers platform limits / 2025-03 higher CPU changelog.
2. **Workers duration:** HTTP **no hard wall-clock limit** while client connected; Cron/Queue consumer **15 min**; `waitUntil` ~30 s after response. Runtime updates can kill long requests after ~30 s grace — relevant for 16-min SSE.
3. **Hyperdrive:** Postgres & MySQL only — **not MongoDB**. WriteBuddy stays on Mongo driver/Atlas.
4. **Containers:** Full Dockerfile Node app; instance types lite→standard-4 (up to 4 vCPU / 12 GiB); disk ephemeral; bill while running; sleep after idle. First provision slow.
5. **nodejs_compat:** Growing Node surface (net/dns/timers…); still **not** full Node — Nest Express not supported as first-class.
6. **Static Assets:** Official SPA path; CF documents migrate Pages → Workers Assets; matches existing `wrangler.toml`.
7. **Queues/Workflows:** Recommended CF pattern for long AI work; WriteBuddy currently **sync** grading — product/UX change if adopted.

---

## Source credibility notes

| Source | Weight |
|---|---|
| developers.cloudflare.com (limits, Containers, Hyperdrive, Static Assets, Workflows) | High — primary |
| Repo deployment + architecture docs + code (timeouts, SSE, modules) | High — ground truth product |
| Nest unofficial Workers adapters / blog ports | Low — incomplete for this stack |
| Generic “run anything on Workers” tutorials | Low — ignore for Nest+Mongo+Redis |

---

## Limitations of this research

- Không benchmark cold-start Containers với image WriteBuddy thực tế.
- Không quote pricing VNĐ exact (CF pricing USD; VPS cost unknown here).
- Không audit Mongo schema size / Atlas tier choice.
- Không validate SePay IP allowlist vs CF proxy IPs.
- Không deep-dive Clerk session edge caching.
- Containers product still evolving (limits raised Feb 2026) — re-check docs before build.

---

## Unresolved questions

1. Web production domain hiện host ở đâu? (repo: no web deploy adapter; wrangler exists — đã deploy chưa?)
2. Mongo production = compose on VPS only hay đã Atlas? (docs show compose template + importer Atlas-friendly env)
3. Accept cold start multi-second/minute for grading API? (UX critical)
4. Payment SSE 16m hard requirement vs poll every 2–5s?
5. Target: reduce VPS ops, global latency, or pure cost? (drives A vs B vs C)
6. Team bandwidth for 8–16w rewrite vs feature roadmap (Full Test history, drills, billing polish)?
7. CF account plan (Workers Paid required for Containers + useful CPU)?

---

## Ranked decision (one line)

**Ship web on Workers Static Assets now; keep NestJS API on VPS (harden with Atlas/Redis managed). Revisit Containers only if VPS ops pain > cold-start tax. Do not rewrite Nest to Workers until grading becomes async job + payment leaves Redis SSE.**

---

**Status:** DONE  
**Summary:** WriteBuddy web fit CF ngay (wrangler SPA sẵn); NestJS API không lift-and-shift lên pure Workers vì Express/Mongo/ioredis/SSE/cron; path đúng là hybrid hoặc Containers + Atlas; rewrite Hono chỉ khi chấp nhận 8–16 tuần và đổi grading/payment model.
