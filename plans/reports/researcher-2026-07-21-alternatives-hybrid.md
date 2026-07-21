# Research: ANGLE 3 — Alternatives & hybrid architectures (not pure Workers)

**Date:** 2026-07-21  
**Role:** Researcher R3  
**Scope:** So sánh A–F deploy alternatives cho WriteBuddy; ranking theo repo hiện tại  
**No code changes.**

---

## Executive summary

**Khuyến nghị chính:** **B → F harden song song → (tuỳ chọn) D/C sau** — không rewrite NestJS sang Workers thuần.

1. **Ngay:** CF Pages (hoặc Workers Assets) cho `apps/web` static — max value, min risk.  
2. **Giữ API NestJS long-lived** (VPS hiện tại hoặc Fly `sin` nếu muốn rời VPS).  
3. **Không** put full NestJS + Mongo + Redis + 60s grading lên pure Workers.  
4. CF Containers (D) = path “Docker-like on CF” **sau** khi Pages ổn; cold-start/webhook SePay cần design.  
5. Split edge/read vs grading (E) = premature cho traffic hiện tại.

**Fact quan trọng (verified 2026-07-21):**  
- API live: `https://api.writebuddy.io.vn/health` → Express + Caddy + Mongo connected.  
- DNS zone đã **Cloudflare** (`jean/randall.ns.cloudflare.com`); `api.*` đã **orange-cloud** (`cf-ray` SIN, CF anycast IPs).  
- Origin VPS `116.118.9.81` = **VN (APNIC ADSL-NET)** — latency user VN tốt cho origin.  
- Web: Vite SPA static; **chưa auto-deploy**; `.env.production` còn trỏ legacy Render URL.  
- API: NestJS + Express multipart + native `mongodb` + `ioredis` + OpenAI grading **timeout 60s** + Full Test 2× sequential + SePay webhook + Clerk + schedule/event-emitter.  
- Compose: API + Redis + Mongo on-box; image `vinhth102/writebuddy-api` multi-arch; GHA SSH deploy đã có.

---

## 0. Repo constraints (fit filter)

| Constraint | Implication |
| --- | --- |
| NestJS + `@nestjs/platform-express` + multer | Long-lived Node process; not Workers isolate model |
| `mongodb` driver TCP | Hyperdrive **không** support Mongo (chỉ Postgres/MySQL) |
| `ioredis` TCP (leaderboard cache, payment pub/sub) | Workers cần Upstash REST / redesign; Containers/VPS OK |
| Grading `GRADING_OPENAI_TIMEOUT_MS = 60_000`; Full Test sequential 2 tasks | Wall-clock dài; pure Worker HTTP ok về duration nhưng CPU/runtime rewrite + client disconnect risk; better long-process |
| `POST /grading/from-file` memory multipart + mammoth/OpenAI extract | Need Node filesystem/buffer semantics; Containers/VPS fit |
| SePay `POST .../webhook/sepay` + public controller | Cần HTTPS ổn định, low cold-start, deterministic routing |
| Clerk backend verify | Edge middleware có thể verify JWT; secret vẫn API-side |
| CLI importer / grading-eval | Không thuộc edge; keep Node runtime |
| BullMQ đã remove | Không bắt buộc queue worker ngay; E là opt-in architecture |
| Web = static Vite | Perfect CF Pages / Workers static assets |
| CF DNS + proxy đã bật | Hybrid cutover DNS/rollback rẻ hơn greenfield |

**Sources (credibility):**  
- Repo: `docs/deployment-guide.md`, `docs/docker-hub-vps-deploy-runbook.md`, `docs/system-architecture.md`, `deploy/vps-docker-compose.yml`, `apps/api/Dockerfile`, `apps/api/package.json`, grading OpenAI runtime.  
- Official CF docs: Containers overview/limits/pricing, Workers CPU/duration limits, Hyperdrive (Postgres/MySQL only).  
- Fly regions (`sin` Singapore, `nrt` Tokyo).  
- Live probe: health + DNS (2026-07-21).

---

## 1. Option table

Scale 1–5 (5 = tốt hơn cho WriteBuddy). **Rewrite cost** 5 = gần như zero rewrite.

| Option | Complexity ↓ | Rewrite cost ↑ | Ops load ↓ | Latency VN | Fit WriteBuddy | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| **B** CF Pages web + API VPS | **5** low | **5** | **4** (web CI mới; API giữ) | **5** web edge + API origin VN | **5** | Best near-term |
| **F** Keep VPS harden (baseline+) | **5** | **5** | **3** (SSH/compose/Caddy still) | **5** API VN | **4** | Control baseline; web vẫn manual gap |
| **C** CF edge web + API Fly/Railway/Render/Coolify | **3** | **4** (Dockerfile reuse) | **3–4** | **4** (Fly `sin` ~good; Render often US worse) | **3.5** | Khi muốn bỏ VPS ops |
| **D** CF Containers NestJS (no rewrite) | **2–3** | **4** (image + Worker proxy) | **3** | **3–4** (placement less VN-native than current origin) | **3** | Maturity/cold-start/webhook risk |
| **E** Split: edge reads + long grading container/VPS/queue | **1–2** | **2** | **2** | **4–5** reads; grading same | **2** now | YAGNI pre-scale |
| **A** Full leave VPS: Pages + Workers/Containers + managed Mongo/Redis | **1–2** | **1–3** | **2–3** | **3–4** | **2** pure Workers; **3** Containers path | Pure Workers = rewrite; Containers+Atlas+Upstash = viable medium-term |

### Trade-off matrix (detail)

| Dimension | A Full CF | B Pages+VPS | C Edge+alt PaaS | D CF Containers | E Split | F VPS+ |
| --- | --- | --- | --- | --- | --- | --- |
| **Perf grading** | Weak on pure Workers; OK Containers | Strong (always-on VN) | Strong if always-on region SIN | OK if warm; cold start risk | Strong grading plane | Strong |
| **Complexity** | High (data plane move) | Lowest delta | Medium migrate | Medium platform learning | Highest product arch | Low |
| **Maintenance** | Less SSH; more CF/bindings | Hybrid 2 surfaces | 2–3 vendors | CF-centric | Multi-plane | Full self-host |
| **Cost (rough MVP)** | Pages free/low + Workers Paid $5 + Containers usage + Atlas M0–M10 + Redis | VPS (đã có) + Pages ~$0 | Fly shared ~$5–15+ + Pages + Atlas | Workers Paid + container GB/vCPU-sec + managed DB | Higher eng cost than infra | VPS only |
| **SePay reliability** | Containers sleep risk; pure Workers rewrite path OK if always reachable | Best (current) | Good if no scale-to-zero | Risk if `sleepAfter` + no min instances | Webhook on durable plane | Best |
| **Adoption risk** | High rewrite; Hyperdrive≠Mongo | Low | Medium vendor lock/region | Medium-new product (GA-ish, still evolving limits) | High eng | Low |

### Cost / ops rough (VN market)

| Component | Rough | Note |
| --- | --- | --- |
| CF Pages / static | $0–few | SPA + SPA fallback |
| Workers Paid | $5/mo base | Needed for Containers |
| CF Containers | usage-based; memory provisioned while awake; CPU active | `basic` 1GiB hoặc `standard-1` 4GiB for Nest; sleep saves $ |
| VPS current | sunk / known | Origin already VN + CF proxy |
| Atlas | M0 free → paid when prod | Prefer over compose Mongo for HA if leave VPS |
| Upstash Redis / Redis Cloud | free tier → paid | Replace compose Redis if API leaves VPS |
| Fly `sin` shared-cpu | ~few–tens USD | Good VN/SEA latency alternative |
| Railway/Render | similar PaaS; Render historically used (legacy env) | Watch cold start free tiers |

**Latency VN reality:**  
- Static assets on CF edge: excellent.  
- API origin VN behind CF proxy: already good (cf-ray SIN → origin VN).  
- Moving API to US-only PaaS **worsens** grading RTT for VN users. Prefer `sin` / keep VN VPS.

---

## 2. Hybrid cutover strategies

### 2.1 Dual-run

| Phase | Action |
| --- | --- |
| 0 | Confirm CF zone ownership (already yes). Fix `VITE_API_URL` → `https://api.writebuddy.io.vn`. |
| 1 | Deploy web to Pages preview URL; point `VITE_API_URL` same API; CORS add Pages origin. |
| 2 | Dual DNS: `app.writebuddy.io.vn` / apex → Pages; keep old static host if any. |
| 3 | Smoke: Clerk login, questions list, grading, rewrite, SePay webhook still hits VPS API. |
| 4 | (Optional) API dual: second container host (Fly/CF Container) behind `api-canary.*`; shadow traffic or internal only. |
| 5 | Cut primary API DNS only after health + webhook + grading SLOs. |

### 2.2 DNS (already CF)

```text
writebuddy.io.vn / app.*  → CF Pages custom domain (proxied)
api.writebuddy.io.vn      → keep proxied → origin VPS:443 (Caddy)  [status quo]
```

Rollback DNS: Pages custom domain remove / CNAME back; API origin unchanged = near-zero risk for payments.

### 2.3 Rollback matrix

| Change | Rollback |
| --- | --- |
| Pages web | Re-point domain to previous host or previous Pages deployment |
| API image (VPS) | Compose `image:sha` previous + `up -d` (đã có Docker Hub tags) |
| API host move | DNS origin back to VPS; keep old compose running ≥ cleanup window |
| CF Container canary | Route 0% traffic; keep VPS primary |
| Managed Mongo cutover | Connection string flip only after dump/restore verify; keep old until TTL |

### 2.4 SePay / Clerk cutover notes

- **SePay:** webhook URL must remain reachable; update SePay dashboard only after new origin stable; prefer keep path on durable always-on API.  
- **Clerk:** frontend publishable key + allowed origins for Pages domains; backend secret stays API.  
- **CORS:** `CORS_ORIGIN` must include production web domain(s).

---

## 3. What to put on CF first (max value, min risk)

**Ranked first moves:**

1. **Static web → CF Pages (or Workers static assets)**  
   - Gap docs: “web chưa auto-deploy”, roadmap: “Add web deployment…”.  
   - SPA fallback `index.html`.  
   - GHA: build `apps/web` → deploy Pages.  
   - Env: `VITE_API_URL`, `VITE_CLERK_*`, Sentry/FB pixel.  

2. **CDN / cache headers for assets** (automatic on Pages).  

3. **Optional edge:**  
   - Security headers, redirects, basic bot rules (WAF already if proxied).  
   - **Not** full auth business logic yet.  

4. **Observability:** CF Analytics for web; keep Sentry.  

5. **Later:** Worker as BFF only for read-cache (questions list) **if** measured need — not day 1.

**Do first for API without leaving VPS:**  
- Keep GHA Docker Hub → compose.  
- Atlas migration optional (ops, not CF).  
- GitHub `environment: production`, deeper smoke (grading/SePay), Discord alerts already partial.

---

## 4. What must NOT go on Workers without redesign

| Workload | Why blocked on pure Workers |
| --- | --- |
| Full NestJS bootstrap | Express/Nest lifecycle, DI, schedule, CLI, not isolate-first |
| Native Mongo driver long pool | No Hyperdrive for Mongo; connection model + cold isolates pain |
| `ioredis` TCP + pub/sub payment events | Need Redis protocol/TCP or REST redesign |
| Sync grading 60s + Full Test ~2× | Feasible only after rewrite + streaming/queue UX; not drop-in |
| Multipart file grading + mammoth | Better Node container; Worker multipart possible but different stack |
| `@nestjs/schedule` / event-emitter in-process | Need Cron Triggers / Queues / Workflows redesign |
| nest-commander importer & eval harness | Batch Node jobs, not edge |
| Redis-backed leaderboard cache as-is | Port to KV/Upstash or keep Redis beside container |
| Assuming Hyperdrive “fixes Mongo” | **False** — Hyperdrive = Postgres/MySQL only (official) |

**CF Containers note:** chạy NestJS image **có thể** không rewrite — nhưng **không** “pure Workers”. Vẫn cần: Worker proxy, instance sizing, sleep policy, secrets, external Mongo/Redis (compose Mongo trong Container image không bền — disk ephemeral relative to product data).

---

## 5. Recommendation ranking (this repo)

### Ranked choice

| Rank | Option | Verdict |
| --- | --- | --- |
| **1** | **B — CF Pages web + keep API on VPS** | **Ship this.** Lowest risk, closes biggest gap (web deploy), preserves VN origin + SePay + Nest. |
| **2** | **F — Harden VPS (status quo+)** | Parallel track: prod GH environment, pull auth, deep smoke, Mongo backup/Atlas decision, observability, cleanup old container. |
| **3** | **D — CF Containers for NestJS** | Pilot only after Pages; prove cold-start + SePay + 60s grading; use managed Atlas + managed Redis; min warm instances or long `sleepAfter`. |
| **4** | **C — Pages + Fly `sin` (or Coolify) API** | Best “leave VPS” if Containers immature for you; reuse Dockerfile; Atlas/Redis external. Prefer Fly `sin` over US Render for VN. |
| **5** | **A — Full leave VPS** | Only as **Containers + managed data**, not pure Workers rewrite. Sequence: Atlas/Redis out → API container host → decommission VPS. |
| **6** | **E — Split edge/read vs long grading** | Defer until traffic/SLO forces; violates YAGNI today (no queue, low concurrency pain documented as sample-essay lock only). |

### Concrete target architecture (12–16 weeks mindset)

```text
Phase 1 (now):   CF Pages [web] ──HTTPS──► CF proxy ──► VPS NestJS [api] + Redis/Mongo (or Atlas)
Phase 2:         same + VPS harden / optional Atlas
Phase 3a:        optional API → Fly sin OR CF Containers (canary)
Phase 3b:        only if needed: edge cache Worker for public GETs
Avoid:           Nest rewrite to Hono/Workers “for purity”
```

### Why not pure “everything Workers”

- Rewrite cost >> ops savings for solo/small team.  
- Mongo + Redis + Nest + 60s OpenAI = wrong shape for isolates.  
- CF already fronts API; marginal gain from moving origin is small vs Pages gain.  
- Containers path exists if goal is “less VPS SSH” without rewrite.

### Adoption risks by path

| Path | Maturity | Community | Breakage | Abandon risk |
| --- | --- | --- | --- | --- |
| Pages | High | Huge | Low for static SPA | Low |
| VPS compose | High (self) | N/A | Operator error | You own it |
| Fly Machines | High | Strong | Pricing/region capacity | Low |
| Railway/Render | High | Strong | Free-tier sleep | Low–med |
| CF Containers | Newer product, limits expanding 2025–2026 | Growing | API/instance type churn possible | Med (CF committed but evolving) |
| Pure Workers Nest | N/A unfit | — | — | — |

---

## 6. Option deep-dives (A–F)

### A) Full leave VPS: Pages + Workers/Containers + managed Mongo/Redis

- **Pages:** yes.  
- **API:** pure Workers = **no** without redesign; Containers = possible with Worker front + Nest image.  
- **Data:** Atlas + Upstash/Redis Cloud mandatory (don’t run durable Mongo only inside sleepable container).  
- **Fit:** medium-term exit VPS; not first sprint.  
- **Risk:** data migration, webhook cutover, cost model on always-warm containers.

### B) Hybrid: Pages web + API VPS (temp → có thể dài hạn)

- **Fit:** excellent.  
- **Ops:** add web pipeline only.  
- **Latency VN:** best combo (edge assets + VN origin).  
- **Rollback:** trivial.

### C) Hybrid: CF edge + API elsewhere (Fly / Railway / Render / Coolify)

| Host | Nest Docker | VN latency | SePay | Note |
| --- | --- | --- | --- | --- |
| Fly `sin` | Excellent | Good SEA | Good always-on | Strong leave-VPS candidate |
| Coolify on other VPS | Excellent | Depends DC | Good | Still self-host |
| Railway | Good | Often non-SEA | Watch region | Simple DX |
| Render | Good (legacy URL in repo) | Often worse VN | Free tier sleep bad | Avoid free sleep for webhooks |

### D) CF Containers NestJS without rewrite

- Official model: Worker + Durable Object Container class, `defaultPort`, `sleepAfter`, image from Dockerfile.  
- Instance: Nest likely **`basic` (1 GiB)** min; prefer **`standard-1`** if memory spikes on grading.  
- **Must:** external Mongo/Redis; health route; secrets via CF; multi-instance routing (`getRandom`) for stateless.  
- **Webhook:** disable aggressive sleep or keep-alive / min instance strategy.  
- **Pricing:** Workers Paid + container memory-time while awake + DO + egress.

### E) Split API edge reads / long grading

- Edge candidates later: `GET /writing-questions`, guides, collocations (cacheable public).  
- Durable: `POST /grading*`, rewrite, payments, webhooks, submissions.  
- Cost: dual deploy, auth consistency, cache invalidation.  
- **Now:** no — product still launch-prep; KISS.

### F) Keep VPS harden (control baseline)

- Already: multi-arch image, loopback bind, Caddy, CF proxy, health poll deploy.  
- Gaps: web deploy, GH production env, deep smoke, Mongo backup/HA, Redis durability, old container cleanup, Docker Hub pull auth.  
- Use as **baseline cost/ops** against any migration.

---

## 7. Sources

| Source | Weight | Use |
| --- | --- | --- |
| Cloudflare Containers docs (overview, limits, pricing, stateless example) | Official high | D, A |
| Cloudflare Workers limits (CPU vs duration) | Official high | pure Workers feasibility |
| Cloudflare Hyperdrive docs | Official high | Mongo not supported |
| Repo deployment + architecture docs, Dockerfile, compose, package.json | Primary | fit analysis |
| Live DNS/health probe 2026-07-21 | Empirical | CF already in path; VN origin |
| Fly regions docs | Official | C latency |
| Roadmap/deployment gaps | Primary | prioritize web deploy |

---

## 8. Limitations (research chưa cover)

- Không benchmark RTT grading end-to-end CF Container vs VPS.  
- Không quote bill chính xác VPS hiện tại / Atlas tier chọn.  
- Không audit full route list cho edge-cache safety (authz).  
- SePay retry/timeout policy từ vendor docs không re-fetch trong session này.  
- Coolify self-host TCO vs VPS hiện tại chỉ qualitative.  
- Không so sánh chi tiết Workers Assets vs Pages post-migration guide (Pages→Workers trend).

---

## 9. Unresolved questions

1. Domain web production canonical là `writebuddy.io.vn` / `app.*` / khác?  
2. Mongo production hiện compose local hay đã Atlas? (docs mention both paths)  
3. Budget monthly cap cho managed DB/Redis + CF Paid?  
4. SePay webhook URL hiện trỏ domain nào; timeout/retry bao lâu?  
5. Team có chấp nhận cold-start webhook fail một lần khi scale-to-zero?  
6. Mục tiêu rời VPS là **giảm ops** hay **giảm cost** hay **global scale**? (đổi ranking D vs C)  
7. Có cần preview env per-PR cho web+API không?  
8. Legacy `VITE_API_URL=...onrender.com` còn được dùng ở đâu ngoài file?

---

## 10. Bottom line

**Không migrate “everything to Workers”.**  
**Migrate web to Cloudflare first; keep Nest API on durable Node host (VPS VN đã tốt).**  
Containers/Fly = phase 2 exit-VPS options **without Nest rewrite**.  
Split edge API = phase 3+ only.

---

**Status:** DONE  
**Summary:** Ranking B > F > D/C > A > E; pure Workers unfit for Nest/Mongo/Redis/60s grading; CF DNS already proxies API; first win = Pages web auto-deploy.  
**Concerns:** CF Containers cold-start vs SePay; Hyperdrive cannot replace Mongo; confirm production Mongo location before any leave-VPS plan.
