# Researcher Report — ANGLE 4: Risks / Cost / Security / Ops

**Date:** 2026-07-21  
**Scope:** VPS status quo vs Cloudflare Workers-centric deploy for WriteBuddy API  
**Product:** NestJS AI grading API (`api.writebuddy.io.vn` → VPS `116.118.9.81` + Caddy)  
**Method:** repo verify + Cloudflare official docs (limits/pricing/databases/containers, fetched 2026-07-21)  
**No app code changes.**

---

## 0. Ground truth (repo-verified)

| Fact | Evidence |
| --- | --- |
| NestJS long-lived process | `apps/api/src/main.ts` `NestFactory` + `listen` |
| OpenAI grading timeout **60s** | `GRADING_OPENAI_TIMEOUT_MS = 60_000` |
| Full Test grades Task1 **then** Task2 sequential | `grading.controller.ts` `submitFullTestGrading` |
| File multipart ≤ **10 MB**, extract truncate 8000 chars | `MAX_UPLOAD_SIZE_BYTES`, `FileExtractionService` timeout 13s |
| Mongo + Redis on VPS compose | `deploy/vps-docker-compose.yml` |
| Redis uses: **pub/sub payments SSE** + leaderboard cache | `payment-event.service.ts`, `leaderboard-cache.service.ts` |
| Payment SSE holds Redis sub up to **16 min** | `16 * 60 * 1000` timeout |
| SePay webhook: **API key only** (timing-safe), no IP allowlist | `payment.controller.ts` |
| Sentry: API `@sentry/node`, web `@sentry/react` | `main.ts`, web `main.tsx` |
| Cron: expire-orders `* * * * *` + subscription lifecycle daily | `@nestjs/schedule` |
| CLI: importer, crawler, seeds, grading-eval | `apps/api/package.json` scripts |
| Deploy: GHA → Docker Hub → SSH → compose pull → `/health` | `docs/docker-hub-vps-deploy-runbook.md` |
| Web/blog already have `wrangler.toml` (edge static path) | `apps/web`, `apps/blog` |

**Architectural implication:** API is a **stateful-ish Node process** (cron, Redis pub/sub, long SSE, sequential LLM wall-clock, native Mongo driver, multer, mammoth). Pure isolate Workers is not a lift-and-shift.

---

## 1. Risk register

Severity: **C** critical / **H** high / **M** medium / **L** low. Likelihood: **H/M/L**.

| ID | Risk | Sev | Lik | Status quo (VPS) | Workers-centric | Mitigation |
| --- | --- | --- | --- | --- | --- | --- |
| R1 | **NestJS not portable to Workers isolates** (Express/multer/`@nestjs/schedule`/ioredis/process model) | C | H | N/A — designed for Node | Full rewrite (Hono/Itty/etc.) or abandon pure Workers | Prefer **Containers** or keep VPS; do not plan “deploy Nest as Worker” |
| R2 | **LLM wall-clock 30–120s+** (grade 60s; Full Test 2× sequential) | H | H | Fine (process + Caddy timeout config) | HTTP wall-clock unlimited while client connected; **CPU wait on `fetch` not billed**; risk: client disconnect cancels work; runtime deploy grace **30s** can kill long in-flight | Async job pattern (Queue/Workflow + poll); stream progress; raise Caddy/proxy timeouts only on VPS path |
| R3 | **128 MB isolate memory** vs Nest + mammoth + buffered 10MB upload + large JSON grading | H | M | VPS RAM (GBs) OK | OOM → Error 1102 | Stream bodies; offload file extract to Container/Queue; reduce deps |
| R4 | **Worker bundle size** (Paid 10 MB gzip; Free 3 MB) | H | H | Docker image OK | Nest+deps almost certainly exceed isolate bundle | Containers path or rewrite slim framework |
| R5 | **Redis pub/sub not available on CF KV**; Hyperdrive **≠ Redis/Mongo** (Postgres/MySQL only) | H | H | Local Redis works | Need Upstash / DO / redesign SSE | Payment events → Durable Object WebSocket/SSE or Upstash; leaderboard → KV/Cache API |
| R6 | **Mongo from Workers**: no Hyperdrive; pool-per-isolate thrash; Atlas IP allowlist painful (dynamic CF egress) | H | H | Stable long-lived `MongoClient` in container | Connection storms / auth failures | Atlas “0.0.0.0/0” + strong auth, or **Atlas private + Containers/VPS only**; global MongoClient reuse patterns |
| R7 | **Payment SSE 16 min** holds connection + Redis sub | H | M | Works on single process | Isolate churn, DO duration billing if moved, disconnect UX | Short-poll order status; or DO with hibernation WebSocket |
| R8 | **Cron / CLI ops leave platform** | M | H | In-process cron + SSH CLI | Cron Triggers (15 min wall max) ok for light jobs; **CLI importers/crawlers/eval stay off-Workers** | Keep ops box (VPS or laptop); Cron Triggers for expiry only |
| R9 | **Secrets surface** | M | M | `/opt/writebuddy/.env` file + SSH | `wrangler secret` encrypted; less disk leak, more dashboard/API token risk | Secret rotation runbook; least-privilege API tokens; no secrets in repo |
| R10 | **SePay webhook authenticity** | M | M | API key only; public URL via Caddy | Same API key model; CF adds WAF/bot optional | Keep timing-safe key; optional SePay IP allowlist if published; replay protection |
| R11 | **SSRF** if any user URL fetch added | M | L today | Same threat | Workers `fetch` is powerful edge egress | Allowlist hosts (OpenAI, Clerk, SePay, Resend, Mongo only) |
| R12 | **VN latency / data path** | M | M | API in VN VPS — low RTT for VN users to API; OpenAI still overseas | Workers run global; without **Smart Placement** near Mongo/OpenAI, multi-hop worse | Placement near origin DB; measure p95 VN→grade |
| R13 | **Vendor lock-in** (KV/DO/Workflows/Queues idioms) | M | M | Docker portable | High if deep CF bindings | Keep domain logic framework-agnostic; treat bindings as adapters |
| R14 | **Observability gap** | M | M | Docker logs + Sentry Node | Workers Logs (7d paid), Logpush $, Sentry needs Workers SDK | Keep Sentry; enable Workers observability; structured logs |
| R15 | **Cost surprise on Containers/DO duration** for long grading | H | M | Flat VPS | Wall-clock container GB-s / DO duration while LLM waits | Prefer isolate `fetch` wait (no duration bill on Worker CPU) over always-on container for idle; sleepAfter tune |
| R16 | **Cold start** | L–M | M | Warm process | Isolates usually low; **Containers** cold start material for grade path | Min instances / keep-warm only if SLOs demand |
| R17 | **Single-VPS availability** | H | M | SPOF disk/host/SSH | CF multi-colo HA | Backups + health; if migrate, multi-instance Containers or edge |
| R18 | **Compliance / data residency VN** | L–M | L | Data on VN VPS Mongo volume | Essays/grades may leave VN (CF edge + Atlas region + OpenAI US) | Document processor list; Atlas region choice; privacy policy; no strict PDPA-VN certification claimed |

### Ranked residual risk (Workers pure rewrite)

1. R1 Nest portability → **blocks**  
2. R5/R6 data plane (Redis pub/sub + Mongo pooling) → **blocks**  
3. R2/R7 long requests + SSE → **architecture change required**  
4. R3/R4 memory/bundle → **blocks Nest as-is**  
5. R15 cost model if wrong runtime choice  

---

## 2. Cost sketch (order-of-magnitude)

### Assumptions (explicit)

| Assumption | Value used |
| --- | --- |
| VPS (API+Redis+Mongo+Caddy) | **$8–25/mo** typical VN/small VPS band (exact invoice not in repo) |
| Traffic early product | **50k–500k API req/mo**; grading subset **1k–10k grades/mo** |
| Avg non-grade CPU on Worker | **5–15 ms** |
| Grade request wall | **30–60s** mostly I/O wait OpenAI (CPU low if only proxy/parse) |
| Full Test | **~2×** OpenAI calls sequential |
| OpenAI | **dominates** variable cost either path (not CF-specific) |
| CF Workers Paid base | **$5/mo** |
| Included | 10M requests, 30M CPU-ms |
| Excess | $0.30/M req, $0.02/M CPU-ms |
| Hyperdrive | unlimited queries on Paid (Postgres/MySQL only — **unused for Mongo**) |
| Upstash Redis (if needed) | ~$0–10 free/payg early |
| Atlas M0/M10 | $0–57+ if leave VPS Mongo |
| CF Containers (if Nest image) | usage: memory/CPU/disk-time + egress; **long grade holds billable runtime** |

### Scenarios

| Scenario | Infra compute | Data stores | Ballpark total infra* |
| --- | --- | --- | --- |
| **A. Status quo VPS** | $8–25 flat | included on box | **$8–25/mo** |
| **B. Workers-only rewrite** (no Nest) | $5 + ~$0 overage at low traffic | Atlas + Upstash + optional KV | **$5–40/mo** + rewrite labor |
| **C. Workers front + Nest on CF Containers** | $5 + container GB-s during grades | Atlas/Upstash or still VPS data | **$15–80+/mo** highly usage-sensitive |
| **D. Hybrid: web CF + API VPS** (today-ish) | VPS + CF free static | as today | **~$8–25/mo** |

\*Excludes OpenAI, Clerk, Resend, SePay fees, Sentry, domain.

### Cost insight (brutal)

- At WriteBuddy scale, **CF request/CPU pricing is not the problem**.  
- **OpenAI + engineering rewrite + data plane (Mongo/Redis redesign)** are the real costs.  
- Moving Nest to **Containers** can **lose** VPS flat-rate advantage if many concurrent long grades (wall-clock billing).  
- Pure Workers is cheap **only after** rewrite succeeds; rewrite is multi-week, high risk for solo/small team.

### Trade-off matrix

| Dimension | VPS | Pure Workers | Workers+Containers |
| --- | --- | --- | --- |
| Performance (VN API RTT) | Best if VPS VN | Variable / global | Medium |
| LLM long request fit | Excellent | Good if client stays; redesign preferred | Good; cost ↑ with duration |
| Complexity | Low (known) | Very high rewrite | High ops new model |
| Maintenance | SSH/Docker known | CF dashboard + bindings | Dual mental model |
| Cost predictability | High (flat) | High at low traffic | Low (duration) |
| Scale / HA | Weak SPOF | Strong | Stronger than VPS |
| Fit current Nest stack | Native | Poor | Good (image reuse) |

**Ranked cost-efficiency today:** **1) VPS/hybrid D** → **2) pure Workers only post-rewrite B** → **3) Containers C** (only if HA/ops pain on VPS exceeds cost).

---

## 3. Security comparison

| Control | VPS status quo | CF Workers-centric |
| --- | --- | --- |
| **Network exposure** | Good: API bind `127.0.0.1:9001`, Caddy TLS public only | Good: no SSH host; CF edge TLS; originless |
| **SSH / host** | Risk: key leak, unpatched OS, Docker breakout | Eliminated host SSH (ops shift to CF account) |
| **Secrets** | File `.env` chmod 600; human error risk | Encrypted secrets; 5 KB/var; rotation via wrangler/API |
| **SePay webhook** | Shared secret header; **no IP allowlist in code** | Same app logic; can add CF WAF custom rules |
| **WAF / DDoS** | DIY / Caddy only | CF network baseline stronger |
| **SSRF egress** | Process can hit internal Docker net (Redis/Mongo) — careful | No private Docker net; still must allowlist external fetch |
| **Supply chain** | Docker Hub pull + GHA | npm bundle + CF registry/containers |
| **AuthN app** | Clerk JWT (unchanged) | Unchanged if ported carefully |
| **Multi-tenant isolation** | Process shared | Isolate per colo; still shared DB |
| **Audit** | Disk logs | Workers Logs / Logpush; shorter retention unless export |
| **Data residency** | Essays on VPS Mongo volume (VN if host VN) | Edge processing + remote DB region dependent |

**Security verdict:** CF **wins host hardening & DDoS**; VPS **wins data locality & simple trust boundary** (app talks Redis/Mongo on private compose network). SePay security gap (no IP allowlist) is **independent of host** — fix in app or CF WAF either way.

**SSRF note:** Today grading does not fetch user URLs; file path is upload bytes. Risk rises if future “grade from URL” added — Workers makes global egress easy; enforce allowlist.

---

## 4. Ops runbook differences

### Deploy

| Step | VPS | Workers |
| --- | --- | --- |
| CI | GHA `test:ci` → Docker build multi-arch → Docker Hub | GHA → `wrangler deploy` / Workers Builds |
| Release artifact | Image tags `latest` + `sha` | Worker version / container image |
| Cutover | SSH `compose pull && up -d` + health poll | Instant version activate; traffic shift versions |
| Config | VPS `.env` | `wrangler` vars + secrets + bindings |
| Domain | Caddy `api.writebuddy.io.vn` | Workers custom domain / route (DNS at CF) |

### Rollback

| | VPS | Workers |
| --- | --- | --- |
| Method | Retag previous image / old container retained (docs mention manual rollback window) | Rollback Worker version in dashboard/API seconds |
| Data migrations | Manual discipline | Same — DB migrations still hard |
| Risk | Bad image + failed health | Bad Worker instant global blast radius — use percentage/versioned rollout |

### Debug

| | VPS | Workers |
| --- | --- | --- |
| Live logs | `docker logs`, SSH | `wrangler tail`, Workers Logs (Paid 20M events/mo incl.) |
| APM | Sentry Node (exists) | Sentry Workers SDK + CF metrics |
| Repro | Same Node locally | Miniflare/`wrangler dev`; Containers differ from local Docker subtly |
| Profiling | Node inspector on box | CF DevTools CPU/memory for isolates |

### Scheduled jobs & CLI

| Workload | VPS | Workers |
| --- | --- | --- |
| `expire-orders` every minute | `@Cron` | Cron Triggers (ok) |
| Subscription lifecycle | `@Cron` | Cron Triggers |
| `import:writing-questions`, crawlers, eval, seeds | SSH/local CLI | **Keep offline/VPS/laptop** — not request path |
| Payment SSE | Long-lived HTTP | Redesign recommended |

### Ops risk summary

- VPS: **ops simple, HA weak, patching burden**.  
- Workers: **deploy/rollback excellent, debugging & local parity worse, CLI/cron split-brain**.  
- Biggest ops footgun on CF: **assuming Redis/Mongo “just work” like compose**.

---

## 5. Go / No-Go criteria for Workers migration

### NO-GO (pure NestJS → Workers isolates) — **current recommendation**

Trigger if **any** true (all are true today):

1. API remains NestJS + Express + multer + `@nestjs/schedule` without rewrite budget.  
2. Redis **pub/sub** payment SSE required without redesign.  
3. Mongo stays process-pooled driver without serverless connection strategy.  
4. Full Test synchronous sequential grading must return in one HTTP response without job system **and** team refuses client-hold/streaming redesign.  
5. Bundle/memory cannot fit 10 MB / 128 MB after realistic tree-shake.

### CONDITIONAL GO — **CF Containers for API** (not “Workers-centric” pure)

Go only if:

1. VPS SPOF/ops pain measured (incidents, backup gaps).  
2. Prototype: existing Dockerfile runs under CF Containers; p95 grade ≤ current VPS.  
3. Cost model for **N concurrent 60s grades** stays ≤ 2× VPS for 6 months projection.  
4. Mongo/Redis plan: managed Atlas + Upstash **or** data plane remains on VPS (hybrid).  
5. Cron + CLI still have a home.  
6. SePay webhook + Clerk + Sentry verified on new hostname.

### GO (low-risk incremental) — **recommended near-term**

1. Keep **API on VPS**.  
2. Keep/expand **web/blog on Cloudflare** (`wrangler.toml` already).  
3. Optional: CF proxy/WAF in front of `api.writebuddy.io.vn` **without** moving compute (DNS only).  
4. Optional later: extract **read-only** edge cache (questions list) to Worker — not grading.

### GO pure Workers rewrite — only after product/tech gates

1. Rewrite API to Workers-native framework (not Nest).  
2. Grading becomes **async** (Queue/Workflow) + client poll/SSE via DO.  
3. Leaderboard cache on KV; payment events without Redis pub/sub.  
4. Mongo access pattern load-tested (pool/limits).  
5. Full Test / file extract within CPU + memory budgets.  
6. Team accepts 4–8+ week rewrite + dual-run.

### Decision table

| Option | Decision | Rank |
| --- | --- | --- |
| VPS status quo (+ CF static) | **GO keep** | **#1** |
| CF WAF/DNS only in front of VPS API | **GO optional** | **#2** |
| Nest on CF Containers | **CONDITIONAL** | **#3** |
| Pure Workers rewrite | **NO-GO now** | **#4** |

---

## 6. CF platform facts used (research date 2026-07-21)

Sources: [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Connect databases](https://developers.cloudflare.com/workers/databases/connecting-to-databases/), [Hyperdrive](https://developers.cloudflare.com/hyperdrive/), [Containers](https://developers.cloudflare.com/containers/).

| Limit / price | Free | Paid |
| --- | --- | --- |
| Requests | 100k/day | 10M/mo incl. + $0.30/M |
| CPU / request | 10 ms | default 30s, max **5 min** |
| HTTP wall-clock | unlimited (client connected) | same |
| `waitUntil` after response | up to 30s | same |
| Memory / isolate | 128 MB | 128 MB |
| Worker size gzip | 3 MB | 10 MB |
| Startup | 1s | 1s |
| Plan base | $0 | **$5/mo** |
| CPU overage | — | $0.02 / M CPU-ms |
| Subrequests | 50 | 10k default |
| Duration billing Workers | **no** (CPU only) | **no** for HTTP wall wait |
| Hyperdrive DBs | Postgres/MySQL | same — **not Mongo/Redis** |
| Upstash Redis | listed serverless partner via HTTP client | — |
| Cron / Queue / DO alarm wall | — | **15 min** |
| Runtime deploy grace long req | ~30s | same risk |

**LLM proxy suitability:** technically **yes** for paid Workers if work is mostly `fetch(OpenAI)` wait (not CPU). Product fit **no** without redesign for Full Test, SSE, Nest, Redis, Mongo.

**Cold start / latency VN:** isolates usually fine; global placement can **hurt** multi-query Mongo paths vs VN VPS colocated with Mongo. Use Placement if Worker+DB far apart. Containers cold start worse than warm VPS.

---

## 7. Architectural fit (WriteBuddy-specific)

| Component | VPS | Workers pure | Notes |
| --- | --- | --- | --- |
| `POST /grading` 60s | OK | OK if client holds | Prefer async later either host |
| `POST /grading/full-test` sequential | OK | Risky wall + UX | Job or parallel + merge |
| `POST /grading/from-file` 10MB | OK | Memory pressure | Stream / Container |
| Payment SSE + Redis pub/sub | OK | Redesign | DO or poll |
| Leaderboard Redis cache | OK | KV/Cache | Easy-ish |
| Cron schedulers | OK | Cron Triggers | Map 1:1 |
| CLI importers | OK | External | Keep |
| Sentry | Node SDK | Need Workers SDK | Port |
| Clerk / SePay / Resend / OpenAI | HTTP OK | HTTP OK | Secrets only |

**YAGNI:** Do not rebuild entire API on Workers for cost savings that OpenAI dwarfs.  
**KISS:** Hybrid static-on-CF + API-on-VPS matches monorepo reality.  
**DRY:** Shared contracts stay; runtime adapters differ.

---

## 8. Credibility notes

| Source | Weight |
| --- | --- |
| Cloudflare official limits/pricing/docs (fetched same day) | High |
| Repo deploy/grading/payment code | High (ground truth) |
| MongoDB “serverless” community patterns | Medium — Atlas+Workers needs careful pooling; Hyperdrive not applicable |
| Upstash as Redis substitute | Medium-high industry pattern; not load-tested here |
| Exact VPS invoice / real grade p95 | **Unknown** — assumed bands |

---

## 9. Limitations of this research

- No live load test CF vs VPS latency from VN clients.  
- No measured OpenAI $/mo or grade volume from production metrics.  
- Exact VPS provider price not in repo.  
- SePay official egress IP list not retrieved (docs behind login).  
- NestJS bundle size under `wrangler` not measured (qualitative fail expected).  
- CF Containers regional placement for VN not verified empirically.  
- Legal PDPA-VN formal analysis out of scope.

---

## 10. Unresolved questions

1. Actual monthly VPS cost + CPU/RAM headroom under peak Full Test?  
2. Production grade volume & OpenAI bill (drives “infra migration ROI”)?  
3. Is Mongo **only** on VPS volume, or also Atlas URI in some envs?  
4. Caddy proxy timeouts for `/grading` and `/grading/full-test` today?  
5. SePay published webhook source IPs for allowlist?  
6. Acceptable product change: async grading + poll vs sync 60–120s?  
7. Team rewrite budget (weeks) vs Containers experiment (days)?  
8. Must payment UX stay SSE real-time, or is 2s poll OK?  
9. Target RPO/RTO — does VPS SPOF violate product SLA?  
10. Data residency commitments already made to users/marketing?

---

## 11. Bottom line

**Keep API on VPS.** Workers-centric **pure** migration is **NO-GO** for current NestJS + Redis pub/sub + sequential Full Test + compose Mongo. Cost of CF at this scale is noise next to OpenAI and rewrite risk. Optional wins: CF for static web/blog, WAF in front of API, later async grading design **portable** to either host. Revisit Containers only if VPS reliability/ops becomes the bottleneck **and** a cost-controlled prototype passes Go criteria §5.

---

**Status:** DONE  
**Summary:** Pure Cloudflare Workers API migration is NO-GO for WriteBuddy NestJS (timeouts OK for LLM wait, but Nest/Redis pub-sub/Mongo/SSE/bundle block). Keep VPS; optional CF edge/static/WAF; Containers only with cost+prototype gates.  
**Concerns:** Exact VPS invoice and production grade volume not measured; SePay IP list not verified.
