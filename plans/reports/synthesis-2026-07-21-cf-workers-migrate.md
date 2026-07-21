# Synthesis — Migrate deploy WriteBuddy: VPS → Cloudflare Workers?

**Date:** 2026-07-21  
**Mode:** Ordinary parallel researchers (không phải Agent Teams)  
**Inputs:**
- `researcher-2026-07-21-vps-baseline.md` (R1)
- `researcher-2026-07-21-cf-workers-path.md` (R2)
- `researcher-2026-07-21-alternatives-hybrid.md` (R3)
- `researcher-2026-07-21-risks-cost.md` (R4)

---

## 1. Verdict (1 dòng)

**Không migrate NestJS API sang pure Cloudflare Workers.**  
**Ship web lên Cloudflare (Pages / Workers Static Assets) ngay; giữ API Docker trên VPS (đã có CF DNS proxy).**  
**Containers / Fly = phase sau nếu ops VPS đau; rewrite Hono chỉ khi chấp nhận async grading + bỏ Redis SSE.**

---

## 2. Consensus 4 angles

| Topic | R1 Baseline | R2 CF path | R3 Hybrid | R4 Risk/cost | Lead synthesis |
| --- | --- | --- | --- | --- | --- |
| Pure Workers + Nest | P0 block | ❌ no lift | Unfit | **NO-GO** | **NO-GO** |
| Web on CF | Gap (no auto web in API flow) | ✅ ready (`wrangler.toml`) | **#1 ship** | GO low-risk | **Do first** |
| API on VPS | Fit Nest/Mongo/Redis/SSE | Keep | Keep (#1 B) | Keep #1 | **Keep** |
| CF Containers Nest | Option #3 | Rank #2 | Rank #3 | Conditional | Pilot only |
| Workers rewrite | Avoid near-term | 8–16 wks | Avoid | NO-GO now | Defer |
| Cost driver | VPS fixed | CF cheap after rewrite labor | VPS sunk + Pages ~$0 | OpenAI ≫ CF | Infra migrate ≠ cost win |
| VN latency | Origin VN good | Edge web good | CF already fronts API | Global Worker can hurt Mongo RTT | Keep API VN |

---

## 3. Current production shape (ground truth)

```text
Browser
  ├─ apps/web (Vite SPA)  … wrangler/Pages path exists; GHA auto-deploy API ≠ web
  └─ api.writebuddy.io.vn
        └─ Cloudflare DNS/proxy (orange-cloud) → VPS 116.118.9.81
              └─ Caddy :443 → 127.0.0.1:9001
                    └─ Compose: NestJS API + Redis 7 + Mongo 7
```

**CI API:** `main` → `test:ci` → Docker Hub multi-arch → SSH `compose pull/up api` → `/health`.

**API traits blocking pure Workers:**
1. NestJS + Express + multer long process  
2. Sync OpenAI grading 60s; Full Test sequential ~2×  
3. Payment SSE ≤16 min + Redis `SUBSCRIBE`  
4. In-process Nest cron; process-scoped MongoClient + ioredis  
5. Hyperdrive **không** support Mongo  

**Repo already partial CF:**
- `apps/web/wrangler.toml` SPA assets  
- root scripts `deploy:web` / `deploy:blog` (`wrangler pages deploy`)  
- Zone CF already proxies API  

---

## 4. Options ranked (product-specific)

| Rank | Option | Effort | Risk | Khi nào chọn |
| --- | --- | --- | --- | --- |
| **1** | **Hybrid B:** CF Pages/Workers Assets web + Nest API VPS | 1–2 tuần | Low | Default — max value / min risk |
| **2** | **Harden F:** VPS+ (GH prod env, deep smoke, backup Mongo, fix web env) | 1 tuần song song | Low | Luôn làm, không phụ thuộc CF |
| **3** | **CF WAF-only:** giữ origin VPS, tighten WAF/headers | days | Low | Free-ish security win |
| **4** | **Containers D** Nest image + Atlas + managed Redis | 2–4 tuần | Med | Muốn bớt SSH **và** prototype cold-start/SePay OK |
| **5** | **Fly `sin` / Coolify C** leave VPS, reuse Dockerfile | 2–4 tuần | Med | Containers chưa chắc; prefer SEA region |
| **6** | **Full leave A** (Containers+managed data, not pure Workers) | 4–8 tuần | Med–High | Exit VPS có kế hoạch data |
| **7** | **Split E** edge reads vs grading plane | High eng | High | Chỉ khi scale/SLO đo được |
| **⛔** | **Pure Workers rewrite Nest** | 8–16 tuần | High | Chỉ strategic CF bet + async product redesign |

---

## 5. Recommended roadmap

### Phase 0 — Quyết định mục tiêu (1 câu hỏi)

Mục tiêu migrate là gì?

| Goal | Path |
| --- | --- |
| Web CDN + auto deploy | **B** only |
| Bớt patch OS / SSH | **D** or **C** after B |
| Global API edge | **Rewrite** (không phải lift Nest) |
| Tiết kiệm $ infra | **Có thể không worth** — OpenAI dominate |

### Phase 1 — Now (1–2 tuần) — **recommended**

1. Confirm domain web (`writebuddy.io.vn` / `app.*`).  
2. Fix `VITE_API_URL` → `https://api.writebuddy.io.vn` (bỏ legacy Render nếu còn).  
3. Deploy web: `pnpm run deploy:web` hoặc GHA `wrangler pages deploy` / Workers Assets.  
4. CORS + Clerk allowed origins cho domain web mới.  
5. Smoke: login, questions, grading, checkout nếu live.  
6. Docs: update deployment-guide web path.

**API code change:** ~0.

### Phase 2 — Parallel harden VPS (1 tuần)

1. Mongo backup / confirm Atlas vs compose.  
2. GitHub `environment: production` secrets.  
3. Deep smoke (grading multipart, SePay webhook, SSE).  
4. Cleanup old manual container khi window đóng.  
5. Optional: managed Redis/Atlas nếu muốn giảm SPOF data.

### Phase 3 — Optional leave-VPS (chỉ khi Phase 1–2 xong + pain rõ)

**Gate checklist (từ R4):**
- [ ] VPS SPOF/ops pain measured  
- [ ] Prototype: Dockerfile on CF Containers **or** Fly `sin`  
- [ ] p95 Full Test grading ≤ current  
- [ ] Cost N concurrent 60s grades ≤ ~2× VPS (6 mo)  
- [ ] SePay webhook + Clerk + Sentry verified  
- [ ] Cron + CLI still have a home  
- [ ] Data: Atlas + managed Redis external  

### Phase 4 — Pure Workers API (defer)

Chỉ sau:
- Rewrite framework (Hono + contracts)  
- Grading async (Queue/Workflow + poll)  
- Payment không phụ thuộc Redis SSE  
- Mongo access load-tested từ isolates  

---

## 6. Mapping services → CF (quick)

| Service | Keep / Move |
| --- | --- |
| Vite SPA | **→ CF** Pages / Workers Static Assets |
| Nest API HTTP | **Keep VPS** (or later Containers/Fly) |
| Mongo | Compose or **Atlas** — never D1/Hyperdrive as drop-in |
| Redis cache + pub/sub | Keep external Redis / later Upstash+redesign |
| OpenAI grading | Keep sync on Node host; async later portable |
| SePay webhook | Always-on durable origin |
| Clerk / Resend / Sentry | HTTP OK everywhere |
| CLI importer/eval | Local/CI only |

---

## 7. Risk highlight (top 5)

| Sev | Risk | Mitigation |
| --- | --- | --- |
| C | Nest không port isolate Workers | Không plan pure Workers |
| H | Redis SSE 16m + pub/sub | Giữ Node process; poll/DO later |
| H | Mongo pool / no Hyperdrive | Atlas + long-lived Node |
| H | Sync Full Test ~120s | Giữ VPS/Container; async product later |
| M | Containers cold-start vs SePay | min instances / no aggressive sleep |

---

## 8. Cost insight

- VPS flat **~$8–25/mo** (ước lượng) đã cover API+data.  
- CF Workers Paid **$5** + static ~$0 — rẻ cho **web**.  
- Containers duration billing có thể **đắt hơn** VPS nếu nhiều grading concurrent dài.  
- **OpenAI + labor rewrite** là cost thật; CF request pricing không phải bottleneck.  

---

## 9. Go / No-Go

| Decision | Result |
| --- | --- |
| Pure NestJS → Workers isolates | **NO-GO** |
| Web → Cloudflare | **GO** |
| CF proxy/WAF API (status quo+) | **GO optional** |
| Nest → CF Containers | **CONDITIONAL** (gates §Phase 3) |
| Nest rewrite Hono/Workers | **NO-GO now** |

---

## 10. Unresolved questions (merged)

1. Mongo prod = compose volume hay Atlas?  
2. Web domain canonical + đã deploy wrangler/Pages chưa?  
3. `VITE_API_URL` production còn trỏ Render?  
4. SePay/SSE payment live hay paywall disabled?  
5. Mục tiêu migrate: ops / cost / scale / global edge?  
6. Accept cold-start multi-second cho grading API?  
7. Accept async grading UX (poll) vs sync 60–120s?  
8. Payment: bắt buộc SSE 16m hay poll 2–5s OK?  
9. VPS invoice + grade volume + OpenAI bill thực tế?  
10. Data residency commitments marketing/privacy?  
11. CF Workers Paid plan sẵn sàng cho Containers?  
12. SePay source IPs cho allowlist?  

---

## 11. Next actions (actionable)

| # | Action | Owner hint | Blocked by |
| --- | --- | --- | --- |
| 1 | Chốt goal migrate (ops vs edge vs cost) | Product | — |
| 2 | Fix production web env + deploy CF | Eng | Q2 domain |
| 3 | GHA web deploy + CORS/Clerk | Eng | #2 |
| 4 | Confirm Mongo location + backup | Ops | — |
| 5 | **Không** start Nest-on-Workers spike | — | Verdict |
| 6 | Optional later: Containers/Fly spike | Eng | Pain + gates |

---

## 12. Source reports

| File | Angle |
| --- | --- |
| [R1 baseline](./researcher-2026-07-21-vps-baseline.md) | VPS topology, blockers P0–P3 |
| [R2 CF path](./researcher-2026-07-21-cf-workers-path.md) | A/B/C architectures, effort weeks |
| [R3 hybrid](./researcher-2026-07-21-alternatives-hybrid.md) | Options A–F ranking, cutover |
| [R4 risks](./researcher-2026-07-21-risks-cost.md) | Risk register, cost, Go/No-Go |

---

**Status:** DONE  
**Docs impact:** none (research only; update `docs/deployment-guide.md` only when Phase 1 implements)  
**Summary:** Four-angle research agrees: pure Workers API is wrong abstraction for WriteBuddy Nest+Mongo+Redis+sync AI+SSE. First win = Cloudflare for web; keep VPS API; Containers/Fly later; rewrite only with async redesign.
