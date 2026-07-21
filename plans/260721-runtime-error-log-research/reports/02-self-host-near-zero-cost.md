# Research: Self-host / near-zero-cost runtime error + log systems

- **Research date:** 2026-07-21
- **Researcher:** B (self-host angle only)
- **Project:** WriteBuddy (IELTS Writing AI Grader) — NestJS API + Vite/React web, Docker Compose + Caddy trên VPS private
- **Scope:** Đánh giá option self-host / open-source để **lưu runtime error logs** phục vụ bugfix & cải thiện sản phẩm (không phải full SIEM). Ưu tiên free software / free tier cao, ops thấp cho solo/small team.
- **Out of scope:** So sánh sâu SaaS free tier (Researcher A), implement code, CI/CD observability.

### Project fit (đã verify từ repo)

| Fact | Evidence |
| --- | --- |
| API đã self-host VPS, bind `127.0.0.1:9001`, Caddy `api.writebuddy.io.vn` | `docs/deployment-guide.md`, `docs/docker-hub-vps-deploy-runbook.md` |
| Compose hiện tại: `api` + `redis` + `mongodb` | `deploy/vps-docker-compose.yml` |
| Partial Sentry đã có | `apps/api`: `@sentry/node` + `Sentry.init` khi `SENTRY_DSN`; `apps/web`: `@sentry/react` + `VITE_SENTRY_DSN` |
| Mục tiêu | Error store để fix bug, không cần full APM/SIEM ngay |

**Nguồn chính (official docs, 2026-07):**

1. GlitchTip Install — https://glitchtip.com/documentation/install  
2. GlitchTip SDK docs — https://glitchtip.com/sdkdocs  
3. Sentry Self-Hosted — https://develop.sentry.dev/self-hosted/  
4. SigNoz Docker Install — https://signoz.io/docs/install/docker/  
5. Uptrace Install / Docker — https://uptrace.dev/get/install.html , https://uptrace.dev/get/hosted/docker  
6. OpenObserve README / quickstart — https://github.com/openobserve/openobserve , https://openobserve.ai/docs/quickstart  
7. Grafana Loki Docker — https://grafana.com/docs/loki/latest/setup/install/docker/  
8. Sentry NestJS SDK — https://docs.sentry.io/platforms/javascript/guides/nestjs/

---

## 1. Decision criteria cho VPS self-host

| Tiêu chí | Vì sao quan trọng với WriteBuddy | Ngưỡng “chấp nhận được” |
| --- | --- | --- |
| **RAM headroom** | VPS đã chạy API + Redis + Mongo local compose; thêm stack nặng → OOM / swap thrash | ≤ **~1 GB** thêm cho error-only; ≤ **~2 GB** nếu thêm logs nhẹ |
| **Disk growth** | Error events nhỏ; full traces/logs phình nhanh | Error-only + retention 30–90d: **vài GB**; tránh “ingest everything” |
| **Backup** | Solo ops — backup phải simple | 1 volume Postgres hoặc 1 data dir; không Kafka+CH multi-volume nếu không cần |
| **Upgrade pain** | Không có SRE | `compose pull && up -d` + auto-migrate; tránh minor-by-minor only |
| **Error UX** | Cần group issues, stack, release, alert | Sentry-like UI > raw log search |
| **SDK migration** | Đã có `@sentry/node` + `@sentry/react` | Prefer **DSN swap** over rewrite instrumentation |
| **Ops burden** | Solo/small team | ≤ 3 containers phụ; 1 reverse proxy route Caddy |
| **License risk** | Self-host commercial use OK | Prefer MIT/Apache/AGPL clear; note FSL (Sentry) |
| **Security surface** | UI admin không public internet raw | Bind localhost + Caddy auth / private subdomain |

### Workload model (error-only, realistic)

Giả định WriteBuddy early/growth stage:

| Signal | Volume ước lượng | Disk impact |
| --- | --- | --- |
| Unhandled API errors | 10–500 events/day | Rất thấp |
| React client errors | 50–2000 events/day (phụ thuộc traffic + sourcemap noise) | Thấp–trung bình |
| Performance transactions (nếu sample 10%) | 10×–100× error volume | **Cao** — nên tắt hoặc sample ≤1% |
| Full app logs (info+) | GB/ngày nếu verbose | **Không** default cho VPS nhỏ |

**Guidance retention error-only:**

| Retention | GlitchTip-class (events) | Full logs Loki/O2 |
| --- | --- | --- |
| 14 ngày | An toàn, disk ~sub-GB–vài GB | OK nếu filter error-level only |
| 30–90 ngày | Default GlitchTip 90d; 1M events/mo ≈ **~30 GB** (official rough guide) | Cần compaction + drop info logs |
| 180+ ngày | Bật cold storage (GlitchTip DuckDB/S3) hoặc archive dump | Chỉ nếu compliance |

**Rule of thumb WriteBuddy:** error events only, sample rate 1.0 errors / 0–0.01 traces, retention **30–60 ngày** → disk **<< 10 GB** trong giai.

---

## 2. Comparison table

| Option | Min resources (official / realistic small) | Error UX quality | Log retention cost model | NestJS / React fit | Ops burden | Sentry migration path |
| --- | --- | --- | --- | --- | --- | --- |
| **GlitchTip** | Official: **512 MB rec**, 256 MB min, 128 MB+swap; + Postgres; optional Valkey | **Cao** — issue grouping, stack, release, uptime, alerts; Sentry-like | Event retention days env (`GLITCHTIP_RETENTION_DAYS` default 90); ~30 GB / 1M events/mo rough | **Rất cao** — dùng Sentry SDK; DSN → GlitchTip | **Thấp** — 2–3 containers, auto migrate on upgrade | **Best:** đổi DSN only |
| **Sentry self-hosted** | Official **min: 4 CPU, 16 GB RAM + 16 GB swap, 20 GB disk** | **Rất cao** (full Sentry product, trừ AI/Seer SaaS) | `SENTRY_EVENT_RETENTION_DAYS`; disk I/O heavy (Kafka/CH) | Perfect SDK | **Rất cao** — nhiều services, upgrade complex | Zero code change, ops hell |
| **OpenObserve self-host** | Single binary; realistic **0.5–2 GB** small node; Docker 1 container | **Trung bình** — logs/traces/RUM mạnh; error tracking ≠ Sentry issues | Parquet + local/S3; 140× storage claim vs ES; stream retention policies | **Trung bình** — OTLP / JSON ingest; **không** Sentry DSN | **Thấp** — 1 binary | Rewrite instrumentation |
| **Loki + Grafana (+ Alloy)** | Loki single-binary light; stack realistic **1–2 GB** (Loki+Grafana+Alloy); +Tempo nếu traces | **Thấp–TB** cho pure errors (search logs, tự group); Grafana dashboards tốt cho ops logs | Chunk store local/S3; retention config; cost = disk | **Cao cho logs** (pino JSON + docker); **thấp cho browser errors** | **Trung bình** — 2–4 services, query language, dashboards | Không migrate Sentry; parallel path |
| **SigNoz** | Official Docker: **≥ 4 GB RAM**; ClickHouse + Postgres + collector | **TB–cao** cho APM/traces; error modules tốt hơn Loki, kém Sentry issues | ClickHouse TTL; disk grows with spans | **Cao** nếu OTel NestJS + browser; learning curve | **Cao** — Foundry/compose multi-container; CH ops | Không Sentry-compatible; dual-write hoặc replace |
| **Uptrace** | Docker official: **2+ CPU, 4 GB+ RAM, 10 GB+ disk** | **TB–cao** exceptions+traces UI | CH retention (default traces/logs ~7d example config) | **Cao** OTLP Node/browser | **Cao** — CH+PG+Redis+collector; upgrade **minor-by-minor only** | Không Sentry path |
| **Simple JSON logs → file/docker → Loki/O2** | **~0** nếu chỉ docker logs; +0.5–1.5 GB nếu Loki/Grafana | **Thấp** — grep/search, không issue workflow | docker log rotate / Loki retention | NestJS Logger/pino dễ; React cần beacon/OTLP riêng | **Rất thấp** (logs only) | Không thay Sentry; complement |

**Legend UX:** Cao = issue list + fingerprint + notify + release; TB = trace/log search; Thấp = raw logs.

---

## 3. Detailed notes per option

### 3.1 GlitchTip (recommended primary)

**What:** Open-source error tracking + uptime + (newer) OTLP logs; **Sentry-compatible ingestion**.

**Resources (official):**

- Recommended **512 MB RAM**
- Min **256 MB** all-in-one; **128 MB + swap** possible with careful config
- Disk: rough **~30 GB cho 1M events/tháng**
- Stack: app (+ worker optional) + **PostgreSQL 14+** + optional **Valkey/Redis 7+**

**License / cost:** Free self-host; donation suggested (~$5/user/mo) không bắt buộc feature. Hosted free tier cũng tồn tại (ngoài scope chi tiết).

**NestJS/React fit:**

- Repo **đã** dùng `@sentry/node` + `@sentry/react` → chỉ cần `SENTRY_DSN` / `VITE_SENTRY_DSN` trỏ tới `https://glitchtip.<domain>/<key>`
- Docs: install Sentry SDK, set DSN từ project settings; set `auto_session_tracking: false` (GlitchTip không support session tracking)
- Performance: `tracesSampleRate` thấp (0.01) để tiết kiệm disk
- Source maps: GlitchTip CLI upload (không bắt buộc day-1)

**Ops:**

- Docker Compose sample; upgrade = `pull` + restart; **migrations auto**
- Caddy reverse proxy (tương tự nginx sample trong docs) + TLS
- Retention env: `GLITCHTIP_RETENTION_DAYS` (default 90), hot days, cold storage DuckDB/S3 optional
- Backup: **Postgres volume** (+ uploads volume nếu sourcemaps)

**Risks:**

- Không 100% feature-parity Sentry SaaS (profiling AI, một số edge SDK APIs)
- SDK Sentry mới có thể gửi payload GlitchTip chưa parse — test với version hiện tại (`^10.55.0`)
- Postgres partitions + worker: monitor disk, không để event retention vô hạn

**Adoption risk:** Project mature, community ổn, low abandonment vs experimental APM. Small maintainer team nhưng product focused.

**Architectural fit WriteBuddy:** **Best** — reuse code Sentry hiện có, RAM footprint thấp, compose-friendly cạnh API.

---

### 3.2 Sentry self-hosted

**What:** Full Sentry stack self-managed (getsentry/self-hosted).

**Resources (official min):**

- **4 CPU cores**
- **16 GB RAM + 16 GB swap** (recommend 32 GB RAM)
- **20 GB free disk** (thực tế production thường nhiều hơn)

**License:** **FSL (Functional Source License)** — Fair Source, không OSI open source pure; không được resell-as-SaaS competing Sentry. Self-use OK.

**Ops pain:**

- Kafka, ClickHouse, Redis, Postgres, Snuba, Relay, workers… — **hàng chục containers**
- Disk I/O heavy; `iowait > 10%` = underpowered
- Upgrade path non-trivial; community support only
- Không fit VPS “API + Redis + Mongo” nhỏ

**Sentry migration:** Perfect (cùng product). **Nhưng** chi phí RAM/ops **không** near-zero.

**Verdict:** **Reject** cho WriteBuddy VPS hiện tại trừ khi dedicated 16 GB+ box chỉ cho observability.

---

### 3.3 Grafana LGTM: Loki + (optional Tempo) + Grafana + Alloy

**What:** Log aggregation + dashboards; Tempo for traces; không phải error tracker.

**Resources (realistic small):**

| Component | RAM ballpark (single node eval) |
| --- | --- |
| Grafana | 200–400 MB |
| Loki (single binary) | 256–512 MB |
| Alloy / agent | 50–150 MB |
| Tempo (optional) | 256–512 MB+ |
| **Total** | **~1–2 GB** |

Official: Docker/Compose OK for eval; production thường Helm.

**Error UX:** Yếu cho “issues”. Có thể:

- `level=error` queries
- Derived metrics / alerts
- **Không** có fingerprinting/stack grouping/release health như Sentry out-of-box

**NestJS fit:** Excellent cho structured logs:

```text
NestJS Logger / pino JSON → stdout → Alloy docker scrape → Loki → Grafana
```

**React fit:** Browser errors cần riêng (Sentry/GlitchTip hoặc OTel web SDK → Tempo/O2). Loki alone không thay frontend error tracking.

**Ops:** Retention + compaction config; label cardinality discipline (tránh high-cardinality labels). Backup: chunk storage + Grafana sqlite/pg.

**Adoption risk:** Grafana stack mature, low abandonment. Complexity “too many tools” cho solo nếu chỉ cần errors.

**Fit:** **Complement** logs ops, **không** primary error system nếu đã có Sentry code.

---

### 3.4 SigNoz

**What:** Open-source Datadog-like (traces, metrics, logs) trên ClickHouse.

**Resources:** Official Docker install requires **≥ 4 GB RAM** allocated to Docker. Containers: ClickHouse, ClickHouse Keeper, Postgres, OTel collector, SigNoz UI.

**Install note (2026):** Legacy `install.sh` / bundled compose **deprecated** từ v0.130.0; path mới = **Foundry** (`foundryctl cast`). Migration docs exist — thêm friction.

**Error UX:** APM-centric; useful nhưng workflow issue ≠ Sentry. OTLP-first.

**NestJS/React:** OTel Node SDK + browser OTel; **không** reuse Sentry DSN. Dual instrumentation possible nhưng noisy.

**Ops:** ClickHouse disk + upgrades; multi-service. Overkill for “chỉ error logs”.

**Verdict:** Chọn khi cần full APM self-host **và** VPS ≥ 8 GB free. **Không** rank A cho WriteBuddy hiện tại.

---

### 3.5 Uptrace

**What:** Open-source APM (traces/logs/metrics/exceptions) + ClickHouse.

**Resources:**

- Docker guide: **2+ CPU, 4 GB+ RAM, 10 GB+ disk**
- Deps: ClickHouse + PostgreSQL + Redis + OTel Collector
- Scale tables trong docs nhắm TB-scale (không relevant early)

**Ops risks:**

- Upgrade: **chỉ minor-by-minor** supported (1.1→1.2, skip không support)
- Backup CH + PG bắt buộc trước upgrade
- Compose fine for eval; production docs push Ansible/K8s

**NestJS fit:** OTLP gRPC/HTTP 4317/4318. Exceptions UI exists. **Không** Sentry SDK path.

**Verdict:** Tốt hơn SigNoz về “exceptions focus” đôi chút, nhưng cùng class resource. **Rank thấp** cho near-zero VPS.

---

### 3.6 OpenObserve self-host

**What:** Single-binary observability (logs, metrics, traces, RUM); AGPL-3.0 OSS (+ enterprise).

**Resources:** Single process; community practice: chạy ổn trên **1–2 GB** small workloads. Docker: 1 container port **5080**, volume `/data`.

**Storage model:** Parquet columnar; local disk hoặc S3; cost-efficient cho logs dài hạn.

**Error UX:** Có error tracking / RUM screens; paradigm log/trace search, **không** Sentry issue workflow. Immutable data (không edit events).

**NestJS/React:**

- OTLP ingest
- JSON `_json` API
- RUM SDK cho frontend (riêng, không phải `@sentry/react`)

**Ops:** Rất đơn giản day-1. Upgrade binary/image. Backup data dir / object storage. AGPL: self-host OK; note network-copyleft nếu modify & expose as service (thường OK cho internal use — confirm legal nếu resell).

**Fit:** **Strong #2** nếu muốn **logs-first** + future traces, chấp nhận bỏ Sentry SDK path hoặc dual-run.

---

### 3.7 Simple pattern: structured JSON logs → docker → Loki/OpenObserve

**Pattern:**

```text
NestJS (pino/winston JSON) → container stdout
  → Docker json-file log driver (max-size rotate)
  → optional: Alloy/Vector → Loki or OpenObserve
React: keep GlitchTip/Sentry for browser; or send client errors via small POST /client-errors
```

**Pros:** YAGNI, near-zero, debug “what happened on VPS” ngay.  
**Cons:** Không group issues, không release tracking, không sourcemap unminify, alert primitive.

**Fit:** **Always do** structured logs regardless of error platform. **Không** đủ một mình nếu product cần issue inbox.

---

### 3.8 OpenTelemetry collector patterns (NestJS + browser)

| Path | NestJS | Browser | Backend store |
| --- | --- | --- | --- |
| **A. Sentry SDK only** | `@sentry/node` / `@sentry/nestjs` | `@sentry/react` | GlitchTip / Sentry |
| **B. OTLP only** | `@opentelemetry/sdk-node` + auto-instrumentations | `@opentelemetry/sdk-trace-web` | SigNoz / Uptrace / O2 / Tempo |
| **C. Hybrid** | Sentry errors + optional OTLP traces | Sentry errors | GlitchTip + (later) Loki for app logs |

**Recommendation cho WriteBuddy:** **Path A now** (đã partial implement). Path C sau nếu cần log correlation. Tránh Path B full rewrite trừ khi bỏ Sentry/GlitchTip.

**Collector placement:** Nếu OTLP: chạy collector **cùng Docker network**, bind `127.0.0.1:4317/4318`, Caddy không public OTLP ra internet (auth + TLS bắt buộc nếu public).

---

## 4. Trade-off matrix (tóm tắt xếp hạng dimensions)

| Dimension (1=best for WriteBuddy) | GlitchTip | O2 | Loki+Grafana | SigNoz | Uptrace | Sentry SH |
| --- | --- | --- | --- | --- | --- | --- |
| RAM efficiency | 1 | 2 | 3 | 5 | 5 | 6 |
| Error debugging UX | 1 | 4 | 5 | 3 | 3 | 1 |
| Reuse existing Sentry code | 1 | 5 | 5 | 5 | 5 | 1 |
| Ops simplicity | 1 | 1 | 3 | 5 | 5 | 6 |
| Log analytics depth | 4 | 1 | 1 | 2 | 2 | 4 |
| Full APM | 4 | 2 | 3 | 1 | 1 | 2 |
| Near-zero cost fit | 1 | 1 | 2 | 4 | 4 | 6 |

---

## 5. Recommended self-host paths ranked (WriteBuddy VPS)

### Rank A — **GlitchTip on same VPS** (primary recommendation)

**Why #1:**

1. Reuse 100% partial Sentry integration (DSN swap).
2. Official RAM footprint thấp nhất trong class “real error tracker”.
3. Compose + Caddy pattern khớp stack hiện tại.
4. Retention knobs + optional cold storage khi scale.
5. Solo ops: upgrade/migrate đơn giản.

**Implementation sketch (không implement trong research này):**

```text
/opt/glitchtip/docker-compose.yml
  - glitchtip (web+worker or all-in-one)
  - postgres:16
  - valkey (optional; có thể disable → Postgres queue)

Caddy:
  errors.writebuddy.io.vn → reverse_proxy 127.0.0.1:8000
  (basic auth or VPN / IP allowlist recommended)

App:
  SENTRY_DSN=https://...@errors.writebuddy.io.vn/...
  VITE_SENTRY_DSN=...
  tracesSampleRate: 0.0–0.01
  sampleRate: 1.0 (errors)
```

**Acceptance for Rank A:**

- [ ] Free RAM ≥ ~1 GB sau API/Redis/Mongo
- [ ] Postgres volume backup cron
- [ ] Retention ≤ 90d
- [ ] Smoke test captureException từ API + React

**Adoption risk:** Low–medium (test SDK v10 compatibility một lần).

---

### Rank B — **Structured logs + OpenObserve (logs-first complement or alternative)**

**When:** Cần search logs grading/OpenAI failures dài hạn, disk-efficient; hoặc không muốn phụ thuộc Sentry protocol.

**Layout:**

```text
OpenObserve single container (5080 localhost)
  ← API JSON logs via OTLP or HTTP _json
  ← optional Alloy scrape docker logs
GlitchTip vẫn giữ cho browser+issue UX (ideal)
  OR O2 alone nếu chấp nhận UX kém hơn
```

**Trade-off:** Mất issue grouping Sentry-class nếu bỏ GlitchTip. AGPL note.

---

### Rank C — **Minimal Loki + Grafana (ops logs only)**

**When:** Team đã quen Grafana; chỉ muốn centralize container logs; error issues vẫn SaaS free tier hoặc GlitchTip.

**Không** recommend làm **sole** error system.

---

### Explicitly not recommended (current VPS class)

| Option | Reason |
| --- | --- |
| Sentry self-hosted | 16 GB RAM min — wasteful / impossible on small VPS |
| SigNoz full stack | ≥4 GB + ClickHouse ops; Foundry migration friction |
| Uptrace full stack | ≥4 GB; upgrade minor-only pain |
| Full LGTM + Tempo + Prometheus | Over-engineering vs error-only goal (YAGNI) |

---

## 6. When NOT to self-host (prefer SaaS free tier)

Chọn SaaS (Sentry free / GlitchTip hosted / O2 cloud) khi:

1. **Free RAM VPS < ~800 MB–1 GB** sau workload hiện tại → self-host error stack → OOM risk.
2. **Không có thời gian** backup Postgres + monitor disk (solo, ship features > ops).
3. **Event volume** còn trong free SaaS quota (thường 5k errors/mo class) — ROI self-host thấp.
4. **Cần** Seer/AI debug, advanced session replay SaaS-only (Sentry) — self-host thiếu.
5. **Multi-region / compliance** chưa yêu cầu data residency self-host.
6. **Oncall** chưa có — SaaS uptime của error backend quan trọng hơn data locality.

**Hybrid pragmatic:** SaaS Sentry free **hoặc** GlitchTip cloud cho errors + docker log rotate local. Self-host GlitchTip khi: (a) vượt free quota, (b) muốn data on-VPS, (c) đã quen compose ops.

---

## 7. GlitchTip vs Sentry self-host vs Loki — head-to-head

| Question | Winner |
| --- | --- |
| Lowest RAM for real error issues? | **GlitchTip** |
| Best product UX parity with current SDK? | Sentry SH ≈ GlitchTip (SDK); SH wins features, loses ops |
| Best for “what did the container print?” | **Loki** (or O2) |
| Best migration cost from current code? | **GlitchTip** (DSN) = Sentry SH; Loki loses |
| Best near-zero total cost of ownership? | **GlitchTip** |
| Best long-term log cheap storage? | **OpenObserve** / Loki+S3 |
| Fit WriteBuddy monorepo 2026-07? | **GlitchTip primary** |

---

## 8. Data-growth / retention guidance (error-only)

| Policy | Recommendation |
| --- | --- |
| Capture | Errors: 100%. Traces: **0%** day-1, max **1%** later |
| PII | Scrub (repo đã có shared-token scrub pattern) — giữ trước khi self-host |
| Retention | **30–60 days** hot; archive optional |
| Disk alert | Alert khi volume error DB > 80% partition |
| Growth formula (rough) | `disk ≈ events_per_month × avg_event_size × retention_months` — Sentry-like event often **~5–50 KB** compressed/stored depending stack; GlitchTip guide **1M events ≈ 30 GB** → ~30 KB/event average including indexes |
| WriteBuddy early | Expect **<< 100k events/mo** → **<< 3 GB** at 90d nếu no perf spam |
| Kill switch | Env unset `SENTRY_DSN` = no ingest (already pattern in `main.ts`) |

---

## 9. Source credibility notes

| Claim | Source | Credibility |
| --- | --- | --- |
| GlitchTip 512 MB / 256 MB / 30 GB per 1M events | glitchtip.com/documentation/install | Official — high |
| Sentry SH 4C/16GB/20GB | develop.sentry.dev/self-hosted | Official — high |
| SigNoz ≥4 GB | signoz.io/docs/install/docker | Official — high |
| Uptrace Docker 2C/4GB/10GB | uptrace.dev/get/hosted/docker | Official — high |
| Uptrace minor-only upgrades | uptrace.dev/get/install.html | Official — high |
| OpenObserve single binary / AGPL | GitHub README | Official — high |
| Loki docker eval-only production note | grafana.com Loki docker docs | Official — high |
| Community “Loki 256–512 MB” | Inferred from single-binary practice | Medium — validate on target VPS |
| SDK v10 vs GlitchTip parity | Not fully regression-tested here | **Gap** — smoke test required |

---

## 10. Gaps / unresolved questions

1. **Exact free RAM** trên VPS `116.118.9.81` hiện tại sau API+Redis+Mongo? (cần `free -h` / `docker stats` — chưa có số liệu live trong research này)
2. **Mongo trong compose** vs MongoDB Atlas: docs nói Atlas + compose có `mongodb` service — xác nhận production có chạy local Mongo hay không (ảnh hưởng headroom)
3. **GlitchTip compatibility matrix** với `@sentry/node@^10.55` / `@sentry/react@^10.55` — cần 1 smoke test capture
4. Có cần **source maps** web production ngay không? (ảnh hưởng storage + CLI upload)
5. Alert channel preference: email (Resend SMTP?) vs Discord webhook (đã có deploy notify)?
6. Subdomain + auth model cho error UI (public login vs private VPN)?
7. Legal AGPL OpenObserve nếu sau này expose multi-tenant — confirm intent

---

## 11. Concrete recommendation (ranked choice, not option dump)

| Rank | Choice | One-liner |
| --- | --- | --- |
| **A** | **Self-host GlitchTip** | Best fit: Sentry DSN reuse, ~0.5 GB, real error UX, compose+Caddy |
| **B** | **OpenObserve** (+ keep GlitchTip or SaaS for issues) | Logs-first cheap storage; single binary |
| **C** | **Loki + Grafana** | Ops log search only; complement not replace |
| **Avoid** | Sentry self-host / SigNoz / Uptrace on current small VPS | Resource + ops mismatch |

**Immediate next steps (for implementer, not this researcher):**

1. Measure VPS free RAM/disk.
2. If ≥1 GB free → deploy GlitchTip compose + Caddy subdomain.
3. Point `SENTRY_DSN` + `VITE_SENTRY_DSN` to GlitchTip; set `tracesSampleRate: 0`.
4. Enable 30–60d retention; Postgres backup.
5. Optionally add pino JSON + docker log rotate (Rank B/C later).

---

```
Status: DONE
Summary: Self-host research rank GlitchTip #1 for WriteBuddy VPS (Sentry-compatible, ~512MB, low ops); OpenObserve #2 for logs; reject Sentry SH/SigNoz/Uptrace on small VPS. Report at plans/260721-runtime-error-log-research/reports/02-self-host-near-zero-cost.md
Concerns/Blockers: Chưa đo free RAM live trên VPS; chưa smoke-test Sentry SDK v10 ↔ GlitchTip ingest.
```
