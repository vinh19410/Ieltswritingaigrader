# Free-tier SaaS Error Tracking Research — WriteBuddy

- **Research date:** 2026-07-21
- **Researcher:** A (free-tier SaaS angle)
- **Scope:** So sánh free forever / free tier của sản phẩm error tracking + runtime logs phục vụ bắt lỗi production. Ưu tiên **free-tier value cao nhất** cho stack NestJS + Vite/React, đã partial Sentry, PII (essays, grading, share tokens, Clerk IDs).
- **Không cover:** self-host full observability stack (Loki/Tempo/Prometheus bare), APM enterprise contract, SOC2 deep-dive legal.

**Nguồn chính (official pricing, access ~2026-07-21):**
- [Sentry Pricing](https://sentry.io/pricing/) + [Sentry Pricing Docs](https://docs.sentry.io/pricing/)
- [GlitchTip Pricing](https://glitchtip.com/pricing)
- [Better Stack Pricing](https://betterstack.com/pricing)
- [Axiom Pricing](https://axiom.co/pricing)
- [Highlight Pricing](https://www.highlight.io/pricing) + [LD migration blog](https://www.highlight.io/blog/launchdarkly-migration)
- [LaunchDarkly Pricing](https://launchdarkly.com/pricing/)
- [BugSnag Pricing](https://www.bugsnag.com/pricing/)
- [Rollbar Pricing](https://rollbar.com/pricing/)
- [Datadog Pricing](https://www.datadoghq.com/pricing/)
- [OpenObserve Pricing](https://openobserve.ai/pricing/)
- [Grafana Cloud Pricing](https://grafana.com/pricing/)
- [HyperDX Pricing](https://www.hyperdx.io/pricing)

---

## 1. Comparison table

| Product | Free tier limits (key) | Error tracking quality | Logs / APM extras | NestJS SDK | React/Vite SDK | Self-serve ease | Vendor risk |
|---|---|---|---|---|---|---|---|
| **Sentry Developer** | 1 seat; **5k errors**; 5GB logs; 5GB metrics; 5M spans; **50 replays**; 1 uptime + 1 cron; **30d** retention; email alerts only | **Best-in-class** issue grouping, release health, source maps, breadcrumbs | Errors + light logs + tracing + tiny replay | `@sentry/node` / Nest patterns **đã partial trong repo** | `@sentry/react` **đã partial** | Rất cao | Thấp — leader category; free seat=1 là pain |
| **Better Stack** (ex Logtail) | Personal free: **100k exceptions**/mo (90d); **5k replays** (90d); **3GB logs** (3d); 3GB traces (3d); 10 monitors | Cao — **Sentry SDK-compatible**, AI prompts, release tracking | Errors + logs + traces + replay + uptime bundle | Dùng **Sentry Node SDK** trỏ endpoint BS | Dùng **Sentry React SDK** | Cao | Thấp–trung — product mở rộng nhanh; personal-only free |
| **BugSnag Free** | 1 user; **7.5k events** + 1M spans; **7d** retention | Cao — stability score, grouping, breadcrumbs | Errors + light performance; **không logs aggregation** | `@bugsnag/js` + Express plugin (Nest = Express adapter) | `@bugsnag/js` browser / React | Cao | Trung — SmartBear; free retention ngắn |
| **Rollbar Free** | **5k occurrences** + **1k replays**; 30d; unlimited users/projects | Cao — grouping, deploys, telemetry | Errors + session replay; **không logs product** | Node SDK | JS/React SDK | Cao | Trung — mature nhưng slow innovation |
| **GlitchTip Hosted Free** | **1k events**/mo; unlimited projects & members | Trung — Sentry-compatible subset | Events gộp Issues + Uptime + Performance + Releases | Sentry-compatible SDK | Sentry-compatible | Cao hosted; self-host cần ops | Trung — small vendor; **self-host OSS** là điểm mạnh |
| **Axiom Personal** | **500 GB/mo** ingest; 10 GB-hrs query; 25 GB storage; 30d | **Yếu cho pure errors** — query-first, không issue inbox kiểu Sentry | **Logs/events cực mạnh** (free volume) | OTel / HTTP; không first-class Nest error SDK | Browser OTel / ship logs | Cao | Thấp–trung — logs leader; free generous |
| **LaunchDarkly Observability** (thay Highlight) | Developer free: **5k errors** + **5k sessions** + **10M logs** + **10M traces**; 14d; no overages (stop) | Trung–cao (từ Highlight lineage) | Errors + logs + traces + replay + feature flags | LD Observability / OTel path | LD SessionReplay + Observability plugins | Trung — platform flags-first | Trung–cao — product mới sau M&A |
| **Highlight.io** | (legacy free: ~500 sessions) | N/A | N/A | N/A | N/A | N/A | **DEAD** — deprecate **2026-02-28**; **không adopt** |
| **Grafana Cloud Free** | 50GB logs + 50GB traces + 10k series; Frontend 50k sessions; 14d; 3 Grafana users | Trung — frontend errors qua Frontend Observability; **không issue workflow Sentry-class** | Full o11y stack free generous | OTel / Alloy | Faro / Frontend O11y | Trung–cao | Thấp — Grafana Labs stable |
| **HyperDX Free** | **3 GB/mo**; 3d retention; **1 user** | Trung — unified search errors in logs/traces | Logs + traces + sessions (volume-billed) | Node / OTel | Browser SDK | Cao | Trung — small; ClickHouse-based |
| **OpenObserve Cloud** | **14-day free trial only**; no free forever cloud | Trung (errors + RUM claimed) | Logs/metrics/traces/RUM | OTel | OTel / RUM | Cao trial | Trung; **self-host OSS** free forever |
| **Datadog** | Infra Free: **5 hosts**, **1-day** metrics; Error Tracking / APM / Logs = **paid** (trial) | Rất cao (paid) | Full platform (paid) | `dd-trace` / agent | RUM SDK | Trung (complex) | Thấp vendor; **cao cost risk** — no free forever useful for errors |
| **New Relic** | Marketing: **100 GB + 1 user free** (homepage CTA; full rate card JS-heavy) | Cao (paid-tier product) | Full platform free ingest-ish | Node agent | Browser agent | Trung | Trung — free generous historically nhưng seat + complexity; verify current 100GB still active |

**Loại free tier (errors / logs / replay):**

| Product | Errors | Logs | Session Replay |
|---|---|---|---|
| Sentry Free | Yes (5k) | Yes (5GB) | Yes (50 — practically token) |
| Better Stack Free | Yes (100k) | Yes (3GB / 3d) | Yes (5k) |
| BugSnag Free | Yes (7.5k) | No | No (breadcrumbs only) |
| Rollbar Free | Yes (5k) | No | Yes (1k) |
| GlitchTip Free | Yes (1k events) | No | No |
| Axiom Personal | Indirect (log events) | Yes (500GB) | No |
| LD Observability Free | Yes (5k) | Yes (10M) | Yes (5k) |
| Grafana Free | Partial (frontend) | Yes (50GB) | Via Frontend O11y sessions |
| HyperDX Free | Via logs/traces | Yes (3GB) | Limited |
| OpenObserve Cloud | Trial only | Trial only | Trial only |
| Datadog | No free forever | No free forever useful | No free forever |
| Highlight.io | Deprecated | Deprecated | Deprecated |

---

## 2. Detailed notes per product

### 2.1 Sentry (Developer free) — **status quo**
- Official: [sentry.io/pricing](https://sentry.io/pricing/) — Free: 1 user; Error Monitoring **5k**; Logs **5GB**; Metrics **5GB**; Tracing **5M spans**; Replay **50**; retention **30d**; email alerts; **no third-party integrations** on Developer (Slack etc. cần Team $26/mo).
- Docs xác nhận paid base includes 50k errors; Developer table trên pricing page = 5k errors — **đã cross-check UI table**.
- Chất lượng error tracking #1 industry; source maps, release, suspect commits (một số feature Team+).
- **Fit WriteBuddy:** đã có `@sentry/node` + `@sentry/react` partial → cost migration ~0. Seat=1 OK solo founder; 5k errors có thể đủ early traffic nếu filter noise + sample.
- **Trade-off:** free replay gần như vô dụng (50); không Slack alert free; scale users → phải trả Team.

### 2.2 Better Stack — **free-tier volume king cho errors**
- Official free personal: **100,000 exceptions/mo**, retention **90 days**; **5,000 session replays**; logs/traces **3GB @ 3 days**; metrics 30GB; 10 uptime monitors.
- Error tracking **Sentry SDK-compatible** → có thể redirect DSN/endpoint từ stack Sentry hiện có, giảm rewrite.
- Bundle uptime + logs + errors một vendor — tiện solo.
- **Trade-off:** free gắn “personal projects”; logs retention 3 ngày quá ngắn cho post-mortem chậm; feature depth issue workflow có thể thua Sentry mature.
- **Adoption risk:** thấp–trung; product đang expand aggressive (AI SRE, warehouse).

### 2.3 GlitchTip
- Hosted free: **1,000 events/mo**, unlimited projects & members — quá thấp production.
- Event = Issues + Uptime checks + Performance transactions + Release file MB → 1k dễ cháy.
- Self-host OSS: unlimited (ops + storage cost trên VPS hiện có) — option nếu muốn Sentry-like private, data residency essays.
- **Fit:** hosted free **không đủ**; self-host chỉ khi team chấp nhận maintain.

### 2.4 Axiom (Personal free)
- **500 GB/mo** load, 10 GB-hrs query, 25 GB storage, 30d retention, no CC — free logs cực mạnh.
- Không phải error tracker: thiếu issue grouping/merge/release workflow chuẩn; debug qua APL query.
- OTel-friendly; tốt làm **complement** (ship Nest Logger structured + API access logs), không thay Sentry.
- **Trade-off:** query compute free thấp (10 GB-hrs) — scan bừa dễ hết quota.

### 2.5 Highlight.io → LaunchDarkly Observability
- Highlight.io **EOL 2026-02-28**; migrate sang LaunchDarkly.
- **LD Developer free:** 5k Session Replays + 5k Errors; 10M Logs; 10M Traces; 14d retention; unlimited seats; no overages (stop ingest).
- Value free ổn (đặc biệt logs count), nhưng UX error-first + Nest maturity kém Sentry/Better Stack; product identity = feature flags + o11y.
- **Không recommend Highlight brand**; LD chỉ shortlist nếu muốn flags+o11y một chỗ.

### 2.6 BugSnag Free
- Free: **1 user**, **7.5k events**, **1M spans**, **7 days** retention, 50+ platforms.
- Strong mobile/stability heritage; Express plugin usable với Nest.
- **Trade-off:** retention 7d quá ngắn; 1 seat; no log product; paid pricing opaque (“starting at $0” Select/Preferred).

### 2.7 Rollbar Free
- **5k occurrences + 1k replays**/mo; 30d; **unlimited users** (điểm hơn Sentry free).
- Mature error tool; RQL/analyze trên paid.
- **Trade-off:** volume = Sentry free; innovation chậm hơn; Nest không first-class bằng Sentry.

### 2.8 Datadog
- Free forever: Infrastructure **5 hosts**, metrics **1 day** — **không** free Error Tracking / APM / Logs useful.
- Full platform = trial rồi paid (logs ~$0.10/GB ingest + indexing, APM per host, Error Tracking separate SKU).
- **Verdict cho free path:** loại. Overkill + bill shock risk.

### 2.9 OpenObserve Cloud
- Cloud: **14-day free trial**, sau đó $0.50/GB ingest — **không free forever cloud**.
- Self-host OSS free; Self-Hosted Enterprise free ≤50 GB/day ingestion.
- **Verdict free SaaS path:** loại. Self-host option nếu Researcher B/ops angle cover.

### 2.10 Grafana Cloud Free (contender mạnh logs/traces)
- Free always: **50GB logs**, **50GB traces**, 10k metric series, Frontend O11y **50k sessions**, 14d retention, 3 Grafana users.
- Error-first UX yếu hơn Sentry; cần OTel instrumentation + dashboards/alerts tự build.
- **Fit:** complement logs/traces free; không thay error inbox.

### 2.11 HyperDX Free
- 3 GB/mo, 3d retention, 1 user — volume thấp, retention ngắn.
- Unified log/trace search đẹp nhưng free tier thin.
- **Verdict:** không thắng Better Stack / Sentry / Axiom trên free value.

### 2.12 New Relic
- Public CTA: “Start with **100 GB + 1 user free**”.
- Full pricing page interactive/JS — con số chi tiết khó extract static; historically generous free ingest + 1 full platform user.
- Complexity + agent weight cao cho monorepo nhỏ; seat=1 giống Sentry pain.
- **Flag uncertainty:** verify in-console sau signup nếu shortlist; không rank #1 vì agent complexity + product sprawl.

---

## 3. Ranking — free-tier value for **error-first** monitoring

Tiêu chí (weights): free error volume (30%), error product quality (25%), stack fit / migration cost (20%), logs/replay extras free (15%), vendor/retention risk (10%).

| Rank | Product | Score rationale |
|---|---|---|
| **1** | **Better Stack** | 100k exceptions (20× Sentry free) + 5k replays + Sentry-SDK compatible → max free error value, low rewrite |
| **2** | **Sentry Developer** | Best quality + **already in codebase**; 5k đủ early stage; seat=1 OK solo; weak free alerts/replay |
| **3** | **BugSnag Free** | 7.5k events > Sentry free; solid error UX; retention 7d + 1 seat kéo xuống |
| **4** | **Rollbar Free** | 5k + 1k replays + unlimited users; parity volume Sentry, quality hơi thua |
| **5** | **LD Observability Free** | 5k errors + 10M logs + 5k replays; 14d + platform not error-native |
| **6** | **Grafana Cloud Free** | 50GB logs/traces free — logs king phụ; error workflow tự build |
| **7** | **Axiom Personal** | 500GB free logs — **logs-first complement**, không error-first |
| **8** | **GlitchTip Hosted** | 1k events quá thấp; self-host = ops trade-off |
| **9** | **HyperDX Free** | 3GB/3d/1 user — thin |
| **10** | **New Relic Free** | Có thể generous (100GB) nhưng heavy; uncertainty |
| **11** | **OpenObserve Cloud** | Trial only |
| **12** | **Datadog** | No useful free forever errors |
| **—** | **Highlight.io** | **Do not use** (EOL) |

---

## 4. Recommendation shortlist top 3 — WriteBuddy free path

### #1 Better Stack (highest free-tier ROI)
- **Vì sao:** 100k exceptions + 5k replays + Sentry-compatible → tận dụng code Sentry partial, quota headroom lớn khi grading traffic spike.
- **Làm gì:** giữ `@sentry/*` SDK; trỏ transport/DSN sang Better Stack error product; bật scrub essay/share-token (đã có pattern web); dùng 3GB logs cho Nest structured errors only (không full debug log).
- **Rủi ro:** personal free policy; logs 3d — pair Axiom/Grafana nếu cần log retention dài.
- **PII:** beforeSend scrub essays, grading JSON, share tokens, Clerk IDs (giống Sentry).

### #2 Sentry Developer (default “finish what you started”)
- **Vì sao:** đã wire API `main.ts` + `global-exception-filter` + web `main.tsx`; chất lượng debug cao nhất; 5k errors + 5GB logs free đủ pre-scale.
- **Làm gì:** hoàn thiện init (env, sample rates, release, source maps Vite), hard PII scrub, quota alerts; chấp nhận email-only alerts hoặc upgrade Team khi cần Slack.
- **Rủi ro:** 1 seat; 50 replays vô nghĩa; noise (client 4xx) dễ đốt 5k.

### #3 BugSnag Free **hoặc** Axiom Personal (chọn theo gap)
- **BugSnag** nếu muốn **second opinion error tool** / A/B vendor, 7.5k events, không đụng logs.
- **Axiom** nếu gap chính là **log aggregation** (Nest Logger → structured) bên cạnh Sentry errors — 500GB free, 30d; không thay error inbox.
- **Không pick cả hai** cùng lúc (YAGNI); chọn 1 theo gap sau khi #1/#2 quyết.

**Khuyến nghị thực dụng WriteBuddy (free path):**
1. **Ngắn hạn (0 cost, min code):** hoàn thiện **Sentry free** + PII scrub + source maps + release.
2. **Nếu 5k errors chật hoặc cần replay/logs gói:** chuyển DSN sang **Better Stack** (giữ SDK).
3. **Nếu cần log search dài ngày free:** add **Axiom** (logs only) — không thay error product.
4. **Tránh:** Highlight, Datadog free illusion, OpenObserve cloud-as-free, GlitchTip hosted 1k.

---

## 5. Trade-off matrix (top options)

| Dimension | Sentry Free | Better Stack Free | BugSnag Free | Axiom Free |
|---|---|---|---|---|
| Free error quota | 5k | **100k** | 7.5k | N/A (logs) |
| Error UX | **A+** | A− | A | C |
| Free logs | 5GB / 30d | 3GB / **3d** | — | **500GB / 30d** |
| Free replay | 50 | **5k** | — | — |
| Migration from current code | **Zero** | Low (Sentry SDK) | Medium | Medium (OTel/logs) |
| Multi-seat free | No (1) | Yes (personal) | No (1) | Yes |
| Alert channels free | Email | Slack+email (stack) | Basic | Alerts yes |
| PII controls | Strong SDK hooks | SDK + platform | SDK | Ingest scrub / query |
| Cost cliff | Team $26 | Telemetry paid bundles | Opaque Select | Cloud $25+usage |
| Best for WriteBuddy | Baseline polish | Max free errors | Alt error vendor | Log complement |

---

## 6. Architectural fit notes (WriteBuddy-specific)

- **Monorepo:** API NestJS (Docker VPS) + Web Vite (Cloudflare Pages) → browser SDK + Node SDK bắt buộc; Sentry/Better Stack/BugSnag/Rollbar đều cover.
- **Partial Sentry sunk cost:** favor Sentry-compatible path (Sentry stay **or** Better Stack).
- **PII surface:** essays + grading + share tokens — bắt buộc `beforeSend` / `denyUrls` / body scrub; session replay free chỉ an toàn nếu mask input (Better Stack 5k, Sentry 50).
- **No log aggregation today:** error-first trước; logs free (Sentry 5GB / Better Stack 3GB / Axiom 500GB) là phase 2.
- **Solo/small team:** Sentry 1-seat OK; nếu >1 dev cần dashboard → Rollbar unlimited users free hoặc Better Stack hoặc pay Sentry Team.

---

## 7. Gaps / unresolved questions

1. **Better Stack “personal projects” policy** — production SaaS WriteBuddy có bị reclassify / paywall không? Cần ToS check + support email.
2. **Sentry Developer exact log retention** — pricing table 30d lookback free; confirm logs category same.
3. **New Relic 100GB free** — homepage CTA; full rate card không extract sạch từ static fetch — verify in-product nếu ai shortlist.
4. **Actual WriteBuddy error volume** (errors/day prod) chưa đo — quyết 5k vs 100k phụ thuộc metric này.
5. **GlitchTip self-host on existing VPS** — CPU/RAM/disk impact chưa benchmark (ops angle).
6. **LD Observability NestJS first-class support 2026** — post-Highlight maturity unclear.
7. **Conflict với Researcher khác** (self-host OSS, cost paid tiers) — merge ở plan layer.

---

## 8. Sources credibility

| Source | Type | Weight |
|---|---|---|
| Official pricing pages (Sentry, Better Stack, Axiom, BugSnag, Rollbar, GlitchTip, Grafana, LD, OpenObserve, HyperDX, Datadog) | Primary | High |
| Sentry docs pricing | Primary | High |
| Highlight→LD migration blog (official) | Primary EOL notice | High |
| New Relic homepage CTA only | Secondary | Medium — incomplete |
| Third-party blogs/tutorials | Not relied for numbers | — |

**Uncertainty flags:** New Relic free exact; Better Stack personal vs commercial; Highlight site still shows free pricing nhưng service EOL — ignore Highlight live pricing.

---

## 9. Limitations

- Không signup/trial live để verify soft limits, throttling, or DSN setup.
- Không load-test free quotas.
- Không so sánh paid tiers deep (ngoài cliff notes).
- Không audit legal BAA/GDPR DPA wording.
- Không đọc full ToS Better Stack “personal”.
- SDK “NestJS native” = Express-compatible hoặc OTel — không vendor nào Nest-only first-class hơn Sentry docs ecosystem.

---

```
Status: DONE
Summary: So sánh 12+ free-tier error/log SaaS (official pricing 2026-07-21). Top free-tier value: Better Stack (100k exceptions, Sentry-compatible) > Sentry Developer (đã partial, best UX, 5k) > BugSnag/Axiom (alt error hoặc logs). Highlight.io EOL — không dùng.
Concerns/Blockers: Better Stack personal-use policy cho production SaaS chưa confirm ToS; volume lỗi thực tế WriteBuddy chưa đo; New Relic free details incomplete từ static page.
```
