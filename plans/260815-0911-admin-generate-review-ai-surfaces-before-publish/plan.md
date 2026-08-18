---
title: "Admin: generate + review AI surfaces (guide/collocations/sample essay) trước khi publish"
description: "Thêm nút generate + review 3 AI surface (writing guide, collocation suggestions, sample essay) cho câu hỏi draft TRƯỚC khi publish. Admin API endpoints mới (bypass published filter qua option cho phép; 3 GET cached-read owned by 260817), surface badges + publish warning (soft) trên list, review/edit qua dedicated edit page `/admin/questions/$questionId` (260817). ABSORBED 2026-08-17: plan 260817-1408 (issue #218, đóng duplicate) — nút Re-generate 'Tạo lại theo framework hiện tại' trên edit page khi framework version đổi (phase 4–5), force-regenerate có confirm."
status: completed
priority: P2
effort: "3.5d"
branch: develop
issue: 196
tags: [admin, api, frontend, writing-questions, ai-framework, pre-publish-qc]
blockedBy: [260817-1012-admin-question-dedicated-edit-page-and-editable-generated-learning-content]
blocks: []
created: 2026-08-15
---

# Admin: generate + review AI surfaces trước khi publish

## Overview

Owner request (VI verbatim): "tại admin quản trị question sẽ có thêm button generate và review phần hướng dẫn viết, collocation và bài mẫu trước khi public đề bài."

**Cross-plan 2026-08-17:** dedicated edit page + editable caches = `plans/260817-1012-admin-question-dedicated-edit-page-and-editable-generated-learning-content/` **đã ship**. Phase 1–2 không chờ. Phase 2 = **3 POST generate only**; **cấm** thêm/đổi GET (260817 owns 3 GET, 200+`validity`, không 404-on-stale). Phase 3: **drop** dialog 3 tab; **giữ** list badges + publish warning. Generate/regenerate UI = Phase 4–5 trên `/admin/questions/$questionId`.

**Cross-plan 2026-08-17 (2) — MERGE:** nút Re-generate per-surface trên edit page (trigger framework version đổi, request owner: "khi đổi framework version thì hiển thị button re-generate ở màn hình admin question detail") được **absorb vào plan này** làm Phase 4–5 (web data layer + tab UI + tests) — issue #218 đóng duplicate của #196. Kongming GO 5/5 fork ngày 2026-08-17: essay hiện nút ở stale/legacy/**empty** (version bump → entry mới vắng → 404 empty, không phải stale banner); guide/collocations stale-only (empty = chưa generate thuộc pre-publish flow); nút KHÔNG dùng `force` (version-change = natural cache-miss; force là QC re-roll scope cũ, chỉ qua API); archived disabled; baseline UX spinner + invalidate success/error, không polling.

**Follow-up 2026-08-17 (3):** owner đổi nghĩa action — "Tạo lại theo framework hiện tại" = regenerate **cả 3 tab** linked (G→C→E). Plan mới: `plans/260817-1846-admin-linked-3-tab-regenerate-learning-content/` (issue #220). Override **chỉ** action đó: 1 nút section + `?force=true` trên 3 POST sẵn có. **Không** đảo 1-surface/HTTP, 409 essay lẻ, archived 409, GET/PATCH 0 AI. Phase 4–5 per-tab generate UI **superseded**.

Hiện trạng (verified by scout 2026-08-15): 3 AI surface sinh lazy trên lần truy cập công khai đầu tiên (ship 2026-08-14, plan `260814-sample-essay-guide-anchored-lazy-generation`) — user đầu tiên chịu wait 15-60s và trigger paid generation, không có human QC trước khi đề bài public. Nguyễn nhân gốc rễ: **mọi đường generate/read của 3 service đều hard-filter `status: 'published'`** (`writing-guide.service.ts:22,91-94,128-131,317`; `collocation.service.ts:9,52-55,72-75`; `sample-essay.service.ts:11,28-31`; `sample-essay-framework.service.ts:18,122,189-197`) — câu hỏi `draft` không thể generate surface qua service hiện tại.

Giải pháp (kongming GO toàn bộ 5 fork, checkpoint 2026-08-15):
1. Service layer: thread option `{ allowUnpublished: boolean }` qua 3 service (public paths giữ nguyên filter).
2. Admin API: 3 POST generate (`?force=`) + 3 GET cached-read (không bao giờ spend ngầm) trên `POST/GET /admin/questions/:id/...`, theo pattern verb-route có sẵn (`remove-watermark`).
3. Admin FE (rewrite 2026-08-17): list giữ surface badges + publish confirm warning (soft — KHÔNG hard-block). Review/edit 3 surface qua dedicated edit page `/admin/questions/$questionId` (plan 260817 đã ship tabs + editors, 0 AI). Nút generate per-surface gắn lên edit page — **absorbed thành Phase 4–5 của plan này** (issue #218), không dialog.
4. CollocationService bổ sung in-flight dedupe (pattern của guide service) chống double-spend.
5. Surface flags theo đúng predicate public read path (`hasSampleEssay` check sourceHash validity + legacy presence) — tránh false ✓ sau khi regen guide/collocations làm stale essay cache. (Red-team 2026-08-15: 15 finding áp dụng thêm — xem Red Team Review.)

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Admin generate được 3 surface cho câu hỏi `draft` (trước publish), cache đúng chỗ hiện tại (writingGuide / collocationSuggestions / sampleEssayFrameworks[version]) | P1 |
| 2 | Admin review/edit 3 surface trên `/admin/questions/$questionId` (dedicated edit page — GET/PATCH 0 AI, editors plan 260817 đã ship); list giữ badges + publish warning | P1 |
| 3 | Bảng admin hiển thị trạng thái surface (✓/✗/stale); publish toggle warn (soft, non-blocking) khi thiếu surface | P1 |
| 4 | Force-regenerate có confirm (cảnh báo spend + cascade: regen guide/collocations làm stale essay) | P2 |
| 5 | Public paths không đổi: lazy generation cho published questions giữ nguyên, draft vẫn 404 trên endpoint công khai | P1 |
| 6 | Nút "Tạo lại theo framework hiện tại" trên edit page khi framework version đổi: essay stale/legacy/empty, guide/collocations stale → POST generate (no force) → `validity: current` | P1 |

## Non-Goals

- Không hard-block publish khi thiếu surface (bulk publish + legacy published questions phải không bị phá).
- Không batch/bulk generate trên UI (CLI prewarm hiện có đủ cho batch).
- Không refactor public panels (`WritingGuidePanel`, `CollocationSuggestionsPanel`) để tái dùng cho admin — chúng self-fetch endpoint công khai (404 với draft); admin dialog render read-only riêng, giản lược.
- Không thêm job queue / polling (BullMQ/Redis đã bị remove có chủ đích; sync per-surface theo precedent remove-watermark).

## Key Design Decisions (kongming-reviewed)

| Fork | Quyết định | Lý do / Alternatives bị loại |
|------|-----------|------------------------------|
| Đường generate cho draft | Option `{ allowUnpublished }` thread qua service hiện có, gọi từ admin endpoint | Không flip status tạm sang published (race + audit pollution); không nhân bản service (DRY violation) |
| Sync vs async | Sync POST **một** surface / request; admin tự bấm tuần tự G → C → E | Mega-endpoint / "Tạo tất cả" / essay tự sinh deps ~90-120s vượt proxy; job queue = machinery không xứng đáng |
| Review surface | GET 260817 (200+`validity`) + edit page tabs; **không** dialog 3 tab | Public panels self-fetch 404 với draft |
| Publish gating | Soft: badges + confirm warning, publish vẫn được | Hard-block phá bulk publish, ép spend mọi câu hỏi, chặn legacy |
| Regeneration | Generate = get-or-generate (idempotent); `?force=true` API-only; UI không force | QC re-roll chỉ qua API; version-change = natural miss / unset-stale-hash |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [API: service layer — allowUnpublished + dedupe + force + surface flags](./phase-01-api-service-layer-allow-unpublished.md) | todo |
| 2 | [API: admin generate endpoints only](./phase-02-api-admin-generate-review-endpoints.md) | todo |
| 3 | [Web: surface badges + publish warning](./phase-03-web-admin-generate-buttons-review-dialog.md) | todo |
| 4 | [Web data layer: verify contracts + api-client + mutation hooks (regenerate)](./phase-04-web-data-layer-regenerate-api-client-mutations.md) | todo |
| 5 | [Web tab UI: RegenerateSurfaceButton + confirm dialog + tests](./phase-05-web-tab-ui-regenerate-buttons-tests.md) | todo |
| 6 | [Docs + final verification](./phase-06-docs-final-verification.md) | todo |

Phase 1 → 2 tuần tự, **unblocked**. Phase 3 không còn chờ 260817 (đã completed — GET `validity` + edit page đã ship). Phase 4 → 5 → 6 tuần tự sau phase 2 (phase 4 verify contracts của phase 2). Phase 2 **không** tạo GET 404-on-stale trùng — reuse GET 260817.

## Success Criteria

- [ ] Draft question: POST generate 3 surface trả 200 + data, cache ghi đúng field; public GET vẫn 404 với chính question đó
- [ ] Admin GET surface (owned by 260817): cached-read, 0 AI; stale-parseable → 200 + `validity`; 404 chỉ absent/unparseable. Badge G/C/E `has*` = public **sẽ không** `generateOnDemand` (essay = `currentEntry` hash+normalize only — legacy/stale = ✗; GET vẫn 200+`legacy`)
- [ ] Flags: `hasWritingGuide` = `isFreshGuide`; `hasCollocations` = parse **và** `COLLOCATION_PROMPT_VERSION`; `hasSampleEssay` = `currentEntry` only (không OR legacy)
- [ ] Double-click generate collocations chỉ 1 AI call (một instance service qua 2 module)
- [ ] `?force=true` bypass in-flight, không trả pre-force, không serve-stale; orphan write matchedCount 0; guide regen → `hasSampleEssay` false
- [ ] Guide/collocations write check matchedCount; essay **giữ** CAS `sourceHash`+`generatedAt`; **stale-hash same-version phải `$unset` entry trước AI** rồi persist nhánh `$exists:false` (không thì CAS throw sau khi đã spend)
- [ ] Publish toggle: AlertDialog khi thiếu surface (`has*` false), vẫn publish được
- [ ] Test green; mới phủ allowUnpublished mọi filter generate / force / dedupe / CAS stale-hash / flags / DI wiring + throttle **3 POST** (không 6 route)
- [ ] Usage log ghi `@UserId()` trên admin generate (không `'system'`)
- [ ] UI generate: G/C **empty hoặc stale**; essay **empty/stale/legacy**; essay disabled/409 khi G/C chưa current; không tự sinh deps trong cùng request
- [ ] Regen guide → essay stale → nút essay; essay POST → `validity: current` + `source: 'framework'`; legacy → migrate framework entry
- [ ] UI không `force`; confirm spend+cascade; pending khóa action **mọi tab**; archived 409 API + disabled UI; generate invalidate **3** surface keys

## Risks / Rollback

- Proxy timeout: mỗi HTTP chỉ 1 surface; essay POST 409 nếu G/C chưa current. Không timeout config trong `apps/api/src`.
- Spend lặp: reuse `inFlight` hiện có + identity-guard + force write-filter (field absent / token) + 1 instance `CollocationService` + throttle 2/60s **per userId** (process-local, không fleet-wide).
- Stale-hash essay: `$unset` entry trước AI rồi CAS `$exists:false`; orphan force write phải matchedCount 0.
- Public paths không đổi option default; test `getOrGenerate*(draft)` không option → null + 0 OpenAI. Rollback: revert PR.

## Red Team Review

### Session — 2026-08-15
**Findings:** 23 raw → 15 sau dedup (15 accepted, 0 rejected) — 3 reviewers độc lập (Security Adversary/Fact Checker, Failure Mode Analyst/Flow Tracer, Assumption Destroyer/Scope Auditor), tất cả findings có evidence `file:line`. User adjudication: không phản hồi trong phiên — áp dụng theo best judgment (evidence hội tụ đa reviewer), user có thể override.

**Severity breakdown:** 1 Critical, 8 High, 6 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | `CollocationService` thiếu trong `WritingQuestionsModule.exports` (`writing-questions.module.ts:13-14`) — re-provide tạo 2 instance, chia cắt dedupe Map → double-spend (3 reviewer hội tụ); circular import không tồn tại | Critical | Accept | Phase 2 |
| 2 | Bỏ sót essay re-read filter `sample-essay-framework.service.ts:135` (sau deps) — draft essay gen spend 2 AI calls rồi throw | High | Accept | Phase 1 |
| 3 | Flags guide/collocations presence-based mâu thuẫn public predicate (guide version gate `:100`; collocations parse gate `:58-67`) — badge ✓ nhưng public regenerate | High | Accept | Phase 1 |
| 4 | `hasSampleEssay` không pin version key; logic `currentEntry` đã có 2 bản private — tránh copy thứ 3 | High | Accept | Phase 1 |
| 5 | Force-regen bị in-flight dedupe nuốt (key không encode force, `writing-guide.service.ts:243-250`) — force trả nội dung pre-force | High | Accept | Phase 1 |
| 6 | Guide/collocation writes không check matchedCount — status flip mid-gen mất kết quả paid, phantom 200 | High | Accept | Phase 1 |
| 7 | Essay write-guard không bao digest guide/collocation (`:189-197` chỉ guard task/type/prompt/imageUrl) — regen song song lưu essay stale-hash → double paid regen | High | Accept | Phase 1 |
| 8 | "Tạo tất cả" continue-on-fail → essay request tự regen deps nội bộ 90-120s vượt proxy ~100s | High | Accept | Phase 3 |
| 9 | "Timeout precedent remove-watermark" không tồn tại (grep toàn `apps/api/src`: không có timeout config) — plan viện dẫn cơ chế hư cấu | High | Accept | plan.md + Phase 2 |
| 10 | GET review thiếu validity semantics — dialog hiển thị stale content badge coi là ✗; essay response cần `normalizeSampleEssaySections` | Medium | Accept | Phase 2 |
| 11 | Legacy `sampleEssay` fallback (`sample-essay.service.ts:41-46`) — flag/GET mù với legacy; admin force-essay fail vẫn nhận 200 legacy | Medium | Accept | Phase 1+2+3 |
| 12 | Usage log hardcode `userId: 'system'` — không audit được operator burn spend | Medium | Accept | Phase 1+2 |
| 13 | Global throttle 60/min/IP không bound fleet-wide force loop | Medium | Accept | Phase 2 |
| 14 | Invalidate chỉ khi success — precedent remove-watermark invalidate cả onError (server hoàn thành sau proxy timeout) | Medium | Accept | Phase 3 |
| 15 | Misc: render đủ 5 `GuideSection.kind`; disable generate cho archived; `AdminWritingQuestionDocument` thiếu 3 cache fields; updatedAt criterion là "ma" (sort thật `createdAt: -1`, writes hiện tại không bump updatedAt — 3 reviewer verify) | Medium | Accept | Phase 1+3+plan.md |

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01, phase-02, phase-03, phase-04
- Decision deltas checked: 15 (bảng trên)
- Reconciled stale references: 3 — (1) plan.md Risks bỏ claim "tăng timeout như precedent remove-watermark" + bỏ rủi ro circular import (không tồn tại, thay bằng export-gap đã xử lý); (2) plan.md Success Criteria viết lại flags theo public predicate + bỏ criterion updatedAt phantom (thay bằng regression-guard ở phase 1); (3) phase-03 "mọi status" → draft+published generate / archived read-only
- Unresolved contradictions: 0

### Session — 2026-08-17 (vibe red-team, 4 reviewers, HEAD develop)
**Findings:** 36 raw → 15 sau dedup (15 accepted, 0 rejected as blockers; 5-min/question cooldown + re-anchor bump generatedAt + "đừng import WQ module" bị loại: YAGNI / #216-scope / POST cần module).

**Severity:** 4 Critical, 7 High, 4 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | First-generate UI mất: G/C empty không nút; essay empty = mega 3-AI | Critical | Accept | Phase 5+2+1 |
| 2 | No-force essay trên entry stale-hash: CAS `H_new+G_old` miss → throw sau spend | Critical | Accept | Phase 1 |
| 3 | POST phải map schema 260817 (`validity`, essay `source`); cấm raw entry | Critical | Accept | Phase 2+4 |
| 4 | `allowUnpublished` bỏ mọi status — archived vẫn spend | Critical | Accept | Phase 1+2 |
| 5 | Identity-guard Map không chặn orphan `updateOne` sau `$unset` | High | Accept | Phase 1 |
| 6 | Import WQ + đảo test 260817 (cấm import) + liệt kê caller schema/HANDLER_NAMES | High | Accept | Phase 2 |
| 7 | `hasSampleEssay` OR legacy nói dối spend — public **luôn** `generateOnDemand` trước fallback | High | Accept (đảo Session 2: evidence mới `sample-essay.service.ts:36-61`) | Phase 1+3 |
| 8 | Force/admin collocation không được serve-stale | High | Accept | Phase 1 |
| 9 | Admin essay = `generateOnDemand` (không wrapper legacy); thread options vào deps; prewarm/public 0 options | High | Accept | Phase 1+2 |
| 10 | Reuse `inFlight` hiện có — cấm Map thứ 2 | High | Accept | Phase 1 |
| 11 | Generate invalidate cả 3 surface keys (essay deps ghi G/C) | High | Accept | Phase 4 |
| 12 | Citation usage-log/`req.userId` sai; dùng `@UserId()`; public draft test 0 OpenAI; status onError invalidate | Medium | Accept | Phase 1+2+3 |
| 13 | Throttle per userId, bỏ claim fleet-wide / "6 route" | Medium | Accept | Phase 2 |
| 14 | Pending generate khóa action mọi tab (forceMount) | Medium | Accept | Phase 5 |
| 15 | Key Design leftover dialog/"Tạo tất cả"/step GET 404 | Medium | Accept | plan.md+Phase 2 |

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01..06
- Decision deltas checked: 15
- Reconciled stale references: Key Design, success criteria, risks digest-equality, badge legacy, 6-route throttle
- Unresolved contradictions: 0

## Validation Log

### Session 1 — 2026-08-15
**Verification:** skip theo guard — Red Team Review đã kèm bảng fact-check 3 reviewers (~24 claims, mọi citation `file:line` đã verify; 2 claim FAILED của plan gốc đã thành findings 2+9 và được áp). Không còn tag `[UNVERIFIED]`.

**Interview:** 2 câu hỏi — user không phản hồi trong phiên (autonomous), auto-answer theo option Recommended:
1. Publish gate → **Soft warning** (badges + confirm dialog non-blocking; không phá bulk publish/legacy; "trước khi public" thỏa bởi khả năng review + cảnh báo)
2. Force regen → **Có** (confirm spend + cascade; QC loop review→regen cần remedy khi output kém — kongming GO)

**Propagation:** không cần sửa phase files — cả 2 quyết định đã là thiết kế hiện tại của plan (phase 1 force path, phase 3 soft warning). Không delta mới.

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01..04
- Decision deltas checked: 2 (đều confirm trạng thái hiện có)
- Reconciled stale references: 0
- Unresolved contradictions: 0

### Session 2 — 2026-08-17 (vibe #196, HEAD develop@3d0c4467)
**Verification:** Full spot-check trên worktree mới (không red-team worktree v0.0.41). Không interview mới — không đảo quyết định user (soft publish, force qua API, regenerate no-force trên UI).

| Claim | Result | Evidence |
|---|---|---|
| GET 3 surface đã ship, 200+validity | VERIFIED | `admin-writing-questions.controller.ts:135-145` |
| CollocationService chưa export | VERIFIED | `writing-questions.module.ts:22` |
| AdminModule cấm import WQ module (GET 0-AI) | VERIFIED | `admin.module.ts:27-30` — comment phải sửa khi thêm POST |
| Guide filter sites :93-96, :133-136, write :347-349 | VERIFIED | `writing-guide.service.ts` |
| Collocation filter :72-75, :111-114, :126-127, write :169-171 | VERIFIED | `collocation.service.ts` |
| Essay filter :29-32; fw :140, :165; CAS write :236-248 | VERIFIED | `sample-essay.service.ts`, `sample-essay-framework.service.ts` |
| Prewarm/public filters stay published-only | VERIFIED | `learning-content-prewarm.service.ts:187`, `writing-questions.service.ts:37,75` |
| `hasCollocations` phải pin `COLLOCATION_PROMPT_VERSION` | VERIFIED | `collocation.service.ts:81-89` |
| Essay CAS `generatedAt` phải giữ | VERIFIED | `sample-essay-framework.service.ts:175-248` + test `:495-572` |
| `invalidateSurfaces` + watermark onError | VERIFIED | `use-admin-question-mutations.ts:84-90,140-143` |
| List item có `submissionCount` | VERIFIED | `admin-writing-questions-contracts.ts:56-58` |
| Essay tab chưa nhận `status` | VERIFIED | `admin-question-learning-surfaces.tsx:45-47` vs guide/collocations |
| Flags `has*` chưa có trên contracts | VERIFIED | `admin-writing-questions-contracts.ts:30-45` |

- **Tier:** Full
- **Claims checked:** 13
- **Verified:** 13 | **Failed:** 0 | **Unverified:** 0
- Failures: none

**Decisions (reconcile, không đảo user):**
1. Legacy essay badge = ✓ (Finding 11 giữ) — không map `validity === 'current'`
2. Essay write-guard = CAS `sourceHash`+`generatedAt` — không BSON equality
3. `hasCollocations` = parse + `COLLOCATION_PROMPT_VERSION`
4. Integration = B-replay từ develop (kongming GO) — không merge tip `e75bbbb7`

**Propagation:** phase-01 filter enum + CAS + flags; phase-02 AdminModule comment; plan.md success criteria.

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01..06
- Decision deltas checked: 4 (legacy badge, CAS keep, collocation version, B-replay)
- Reconciled stale references: 6 (line numbers Aug 15, BSON write-guard, parse-only collocations, GET-404 criterion, `:135` leftover, blockedBy-wait)
- Unresolved contradictions: 0

## Reports

- Scout report: inline trong phases (citations `file:line`).
- Kongming advisory: GO 5/5 forks + 3 tinh chỉnh (collocation dedupe, sourceHash-validity flag, no-updatedAt-bump) — checkpoint 2026-08-15. Checkpoint 2026-08-17 (regenerate, absorb #218): GO 5/5 — blockedBy-split deprecated bằng MERGE (user decision), essay empty-state include, guide/collocations stale-only, no-force, baseline spinner+invalidate, verify contracts step.
