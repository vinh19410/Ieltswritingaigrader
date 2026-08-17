---
title: "Admin: generate + review AI surfaces (guide/collocations/sample essay) trước khi publish"
description: "Thêm nút generate + review 3 AI surface (writing guide, collocation suggestions, sample essay) cho câu hỏi draft TRƯỚC khi publish. Admin API endpoints mới (bypass published filter qua option cho phép; 3 GET cached-read owned by 260817), surface badges + publish warning (soft) trên list, review/edit qua dedicated edit page `/admin/questions/$questionId` (260817), force-regenerate có confirm (generate UI = follow-up trên edit page)."
status: todo
priority: P2
effort: "2.5d"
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

**Cross-plan 2026-08-17:** dedicated edit page + editable caches = `plans/260817-1012-admin-question-dedicated-edit-page-and-editable-generated-learning-content/`. `blockedBy` đó **chỉ** Phase 3 **review dialog rewrite** — Phase 1–2 **không** chờ (Phase 2 = **3 POST generate only**; **cấm** thêm GET 404-on-stale — 260817 owns 3 GET, 200+`validity`). Phase 3: **drop** dialog 3 tab; **giữ** list badges + publish warning. Generate UI chuyển lên `/admin/questions/$questionId` sau. Success-criterion "GET stale → 404" dưới đây **stale** — sửa khi cook 260817 Phase 4.

Hiện trạng (verified by scout 2026-08-15): 3 AI surface sinh lazy trên lần truy cập công khai đầu tiên (ship 2026-08-14, plan `260814-sample-essay-guide-anchored-lazy-generation`) — user đầu tiên chịu wait 15-60s và trigger paid generation, không có human QC trước khi đề bài public. Nguyễn nhân gốc rễ: **mọi đường generate/read của 3 service đều hard-filter `status: 'published'`** (`writing-guide.service.ts:22,91-94,128-131,317`; `collocation.service.ts:9,52-55,72-75`; `sample-essay.service.ts:11,28-31`; `sample-essay-framework.service.ts:18,122,189-197`) — câu hỏi `draft` không thể generate surface qua service hiện tại.

Giải pháp (kongming GO toàn bộ 5 fork, checkpoint 2026-08-15):
1. Service layer: thread option `{ allowUnpublished: boolean }` qua 3 service (public paths giữ nguyên filter).
2. Admin API: 3 POST generate (`?force=`) + 3 GET cached-read (không bao giờ spend ngầm) trên `POST/GET /admin/questions/:id/...`, theo pattern verb-route có sẵn (`remove-watermark`).
3. Admin FE (rewrite 2026-08-17): list giữ surface badges + publish confirm warning (soft — KHÔNG hard-block). Review/edit 3 surface qua dedicated edit page `/admin/questions/$questionId` (plan 260817 đã ship tabs + editors, 0 AI). Nút generate per-surface = follow-up gắn lên edit page, **không** dialog.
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

## Non-Goals

- Không hard-block publish khi thiếu surface (bulk publish + legacy published questions phải không bị phá).
- Không batch/bulk generate trên UI (CLI prewarm hiện có đủ cho batch).
- Không refactor public panels (`WritingGuidePanel`, `CollocationSuggestionsPanel`) để tái dùng cho admin — chúng self-fetch endpoint công khai (404 với draft); admin dialog render read-only riêng, giản lược.
- Không thêm job queue / polling (BullMQ/Redis đã bị remove có chủ đích; sync per-surface theo precedent remove-watermark).

## Key Design Decisions (kongming-reviewed)

| Fork | Quyết định | Lý do / Alternatives bị loại |
|------|-----------|------------------------------|
| Đường generate cho draft | Option `{ allowUnpublished }` thread qua service hiện có, gọi từ admin endpoint | Không flip status tạm sang published (race + audit pollution); không nhân bản service (DRY violation) |
| Sync vs async | Sync POST per surface; FE "Tạo tất cả" chạy tuần tự guide → collocations → essay (mỗi request bounded ~60s) | Mega-endpoint ~90-120s vượt proxy timeout (~100s Render); job queue = machinery không xứng đáng cho admin action hiếm dùng |
| Review surface | Admin GET endpoints (cached-read only) + dialog 3 tab read-only riêng | Refactor public panels = rủi ro regress UX công khai > lợi ích; admin cần review-grade, không cần pixel parity |
| Publish gating | Soft: badges + confirm warning, publish vẫn được | Hard-block phá bulk publish, ép spend mọi câu hỏi, chặn legacy |
| Regeneration | Generate = get-or-generate (idempotent); `?force=true` unset cache entry rồi generate lại, FE confirm spend | QC loop review→regen là remedy tự nhiên khi AI output kém |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [API: service layer — allowUnpublished + dedupe + force + surface flags](./phase-01-api-service-layer-allow-unpublished.md) | todo |
| 2 | [API: admin generate + review endpoints](./phase-02-api-admin-generate-review-endpoints.md) | todo |
| 3 | [Web: generate buttons + review dialog + badges + publish warning](./phase-03-web-admin-generate-buttons-review-dialog.md) | todo — **blocked** by 260817: rewrite drops review dialog; keep badges + publish warning only |
| 4 | [Docs + final verification](./phase-04-docs-final-verification.md) | todo |

Phase 1 → 2 tuần tự, **unblocked**. Phase 3 chờ 260817 (dialog supersede + GET `validity` đã ship). Phase 2 **không** tạo GET 404-on-stale trùng — reuse GET 260817. Phase 4 cuối.

## Success Criteria

- [ ] Draft question: POST generate 3 surface trả 200 + data, cache ghi đúng field; public GET vẫn 404 với chính question đó
- [ ] Admin GET surface (owned by 260817): cached-read, 0 AI; stale-parseable → 200 + `validity`; 404 chỉ absent/unparseable. Badge `has*` = `validity === 'current'` (cùng public predicate, không version-only)
- [ ] Flags theo public predicate: `hasWritingGuide` = version match **và** parse-valid (cùng public `isFreshGuide` — không version-only); `hasCollocations` = parse-valid; `hasSampleEssay` = entry của `IELTS_WRITING_FRAMEWORK_VERSION` hash-valid HOẶC legacy `sampleEssay` presence
- [ ] Double-click generate collocations chỉ sinh 1 lần AI call (in-flight dedupe, một instance service qua 2 module)
- [ ] `?force=true` bypass in-flight dedupe (không trả nội dung pre-force), unset + regenerate; guide regen → essay stale (hash mismatch, flag false)
- [ ] Cache-write check matchedCount; essay write-guard bao digest guide/collocation (regen giữa chừng → throw, không lưu essay stale)
- [ ] Publish toggle: AlertDialog warning khi thiếu surface, vẫn publish được nếu admin xác nhận
- [ ] Toàn bộ test hiện có green (`pnpm test`, `pnpm run typecheck`); test mới phủ allowUnpublished (đủ mọi filter site) / force / dedupe / write-guards / flags / guard wiring + throttle 6 route mới
- [ ] Usage log ghi operator userId (không còn hardcode `'system'` trên đường admin generate)

## Risks / Rollback

- Proxy timeout essay lạnh — mọi HTTP request chỉ sinh MỘT surface (FE tuần tự + skip essay khi deps fail; KHÔNG có timeout config nào tồn tại trong `apps/api/src` hiện nay — nếu smoke 504, thêm timeout tường minh là công việc mới). Retry an toàn vì get-or-generate idempotent.
- Spend lặp: collocation dedupe (phase 1) + một-instance wiring (phase 2 export `CollocationService`, cấm re-provide) + route throttle 2/60s + operator attribution trong usage log.
- Concurrent admin force-regen guide vs essay đang gen: essay write-guard digest-equality bắt race → throw → admin tạo lại essay (bounded, hiếm).
- Public regression — mọi thay đổi service là additive option, default không đổi; public filter giữ nguyên verbatim. Rollback: revert PR, cache entries cũ vẫn hợp lệ (shape không đổi).
- AdminGuard đủ cho paid spend (Clerk + `ADMIN_USER_IDS` allowlist) — nâng cap bằng throttle riêng + audit attribution như trên.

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

## Reports

- Scout report: inline trong phases (citations `file:line`).
- Kongming advisory: GO 5/5 forks + 3 tinh chỉnh (collocation dedupe, sourceHash-validity flag, no-updatedAt-bump) — checkpoint 2026-08-15.
