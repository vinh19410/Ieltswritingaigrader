# Decision lock — CF migrate WriteBuddy

**Date:** 2026-07-21  
**Parent:** `synthesis-2026-07-21-cf-workers-migrate.md`

---

## Locked answers

| # | Question | Decision |
| --- | --- | --- |
| 1 | Mục tiêu | **Multi-objective:** ops + cost + scale + edge (ưu tiên theo phase, không làm 1-shot) |
| 2 | Mongo | **Atlas** (production data đã managed) |
| 3 | Domain web | **Đã có** (không block DNS) |
| 4 | Payment | **Disabled** hiện tại (SSE/Redis pub/sub không phải constraint prod hiện tại) |
| 5 | Async grading | **Chấp nhận** poll/job UX về sau |

---

## Cách đọc multi-objective

Không optimize 4 mục tiêu cùng lúc trên pure Workers rewrite. Sequence:

| Goal | Primary delivery phase | Mechanism |
| --- | --- | --- |
| **Edge** | Phase 1 | Web SPA on CF (global CDN/static) |
| **Ops** | Phase 1–2 | Ít SSH cho web; optional leave-VPS API later |
| **Scale** | Phase 2–3 | Atlas đã có; API horizontal sau (Containers/Fly multi-instance) khi traffic |
| **Cost** | Continuous | Tránh rewrite premature; tránh Containers always-on đắt; VPS API-only rẻ khi Mongo đã Atlas |

**Brutal:** Cost win lớn nhất = **không** rewrite 8–16 tuần khi payment off + product còn mature. Edge win rẻ = web CF. Ops win vừa = drop Mongo/Redis compose nếu còn trên VPS, API slim.

---

## Revised architecture target

### Near-term (now → ~4 tuần)

```text
Users (VN + global)
  ├─ writebuddy.io.vn (web)  → Cloudflare Pages / Workers Static Assets
  └─ api.writebuddy.io.vn    → CF proxy → VPS NestJS only
                                    └─ MongoDB Atlas (already)
                                    └─ Redis: optional slim (leaderboard only while paywall off)
```

Payment disabled ⇒ Redis pub/sub + SSE **không** block move; vẫn có thể giữ Redis cho leaderboard cache hoặc defer.

### Mid-term (khi ops VPS đau hoặc scale cần HA)

```text
Web  → CF (giữ)
API  → CF Containers OR Fly sin (reuse Dockerfile)
Data → Atlas + managed Redis (Upstash) if needed
```

### Long-term (chỉ khi scale + edge API thật sự cần)

```text
Web     → CF
Reads   → optional edge Worker cache
Grading → async Queue/Workflow + poll (user accepted)
Payment → poll/DO when re-enabled (not Redis SSE)
API     → Hono/Workers-native OR keep Containers
```

---

## What changed vs original NO-GO

| Original risk | With decisions | New weight |
| --- | --- | --- |
| Mongo on VPS compose | Atlas | Lower leave-VPS friction |
| Payment SSE 16m + Redis sub | Paywall disabled | **Not blocking** near-term migrate experiments |
| Sync grading UX change | User accepts async | Pure Workers **long-term** viable |
| Domain unknown | Domain exists | Phase 1 unblocked |
| Multi goals unclear | ops/cost/scale/edge all | Phased multi-track |

**Pure Workers Nest lift-and-shift vẫn NO-GO.**  
**Pure Workers rewrite** chuyển từ “never” → **optional Phase 4** vì async accepted.

---

## Recommended sequence (decision-aligned)

### Phase 1 — Edge + web ops (1–2 tuần) — START HERE

Goal hit: **edge**, partial **ops**, partial **cost** (no VPS for static).

1. Confirm production `VITE_API_URL=https://api.writebuddy.io.vn` + Clerk/Sentry/paywall flags.  
2. Deploy web via existing `pnpm run deploy:web` or GHA Pages/Workers Assets.  
3. Custom domain already present — verify SSL + SPA fallback.  
4. CORS + Clerk allowed origins.  
5. Smoke: auth, questions, grading (paywall off).  

**Do not:** Nest rewrite, Containers, touch payment code.

### Phase 2 — Slim VPS ops + scale baseline (1–2 tuần)

Goal hit: **ops**, **cost**, **scale** foundation.

1. Confirm VPS compose: API only if Mongo already Atlas (drop local mongo service if still in compose).  
2. Redis: keep if leaderboard needs it; else optional remove for simpler box.  
3. Backups/monitoring Atlas; deep health still shallow — add optional smoke later.  
4. GH `environment: production`; optional web deploy workflow.  
5. Document RTO if VPS dies (API down; data safe on Atlas).

### Phase 3 — Leave-VPS API (optional, 2–4 tuần)

Goal hit: **ops** (no SSH), **scale** (multi-instance), maybe **cost** (if VPS bill > managed).

**Prefer order given paywall off + Atlas:**
1. Prototype **Fly `sin` or CF Containers** with existing Dockerfile.  
2. Gates: grade p95, cost vs VPS, cold-start acceptable (grading UX).  
3. Dual-run canary → DNS cutover → keep VPS rollback window.

Payment still off ⇒ webhook/SSE not in critical path.

### Phase 4 — Async grading + edge API (when scale forces)

Goal hit: **scale**, **edge** for API plane, unlock pure Workers path.

1. Job model: `POST /grading` → jobId → poll status.  
2. Queue/Workflow (CF) or Bull on Node — portable design.  
3. Re-enable payment with **poll** (not 16m Redis SSE) by default.  
4. Only then evaluate Hono/Workers rewrite vs keep Containers.

---

## Go / No-Go (updated)

| Option | Decision |
| --- | --- |
| Phase 1 web CF | **GO now** |
| Keep Nest on VPS short-term | **GO** (Atlas already) |
| Drop compose Mongo if residual | **GO** |
| CF Containers / Fly API | **CONDITIONAL** Phase 3 |
| Nest pure Workers lift | **NO-GO** |
| Workers rewrite + async | **GO later** Phase 4 (user accepted async) |
| Re-enable payment with old SSE design | **Avoid** if planning edge; design poll first |

---

## Cost/ops sketch under locked facts

| Item | Implication |
| --- | --- |
| Atlas already paid/free tier | Don’t count “Mongo migrate” eng cost again |
| Payment off | No SePay reliability tax on sleep-to-zero until re-enable |
| Async accepted | Can design grading for cheap isolate/queue later |
| Edge via web CF | Cheapest edge win this week |
| Always-on Nest (VPS/Fly) until async | Simplest grading path while product grows |

---

## Open only for execution (not strategy)

1. Exact production web hostname + Pages project `writebuddy` already live?  
2. VPS compose still runs local Redis/Mongo containers unused?  
3. Timeline re-enable payment (weeks/months)? — drives when SSE redesign must land.  
4. Prefer Fly vs CF Containers for Phase 3?  
5. Start implement Phase 1 now?

---

**Status:** DECISIONS LOCKED  
**Summary:** Multi-goal via phases: CF web first (edge/ops/cost); slim VPS+Atlas (ops/scale); optional Containers/Fly leave-VPS; async+Workers rewrite only Phase 4. Payment off + Atlas + async acceptance de-risk mid/long path; Nest-on-Workers isolate still no.
