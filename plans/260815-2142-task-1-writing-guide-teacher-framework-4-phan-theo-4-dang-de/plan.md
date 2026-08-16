---
title: "Task 1 writing guide teacher framework — 4 phan theo 4 dang de"
description: "Nang cap Task 1 writing guide thanh scaffold 4 phan (Introduction/Overview/Body1/Body2) phan biet 4 dang de, collocation type-aware + cache versioned, va highlight collocation trong bai mau"
status: in-progress
priority: P1
effort: 12h
branch: develop
tags: [api, web, writing-guide, task1, prompt, contract-change, cache-version]
created: 2026-08-15
issue: 200
issueUrl: https://github.com/vinh19410/Ieltswritingaigrader/issues/200
blockedBy: []
blocks: []
---

# Task 1 writing guide teacher framework — 4 phần theo 4 dạng đề

## Overview

Task 1 writing guide hiện là 4 section generic ngắn (contracts fallback path, prompt không type-aware, text-only không image). Owner yêu cầu nâng cấp thành teacher framework giàu như Task 2:

1. **4 phần rõ ràng**: Introduction (paraphrase đề trong 1 câu), Overview, Body 1, Body 2
2. **Overview + Body split theo 4 dạng đề**: no changes (static), changes over time, maps, process
3. **Body guidance**: gộp dữ liệu (dataGrouping) + so sánh dữ liệu (comparisonFocus)
4. **Nhất quán với bài mẫu**: guide → collocations → sample essay đồng bộ (essay anchor theo guide; collocation suggestion sync)
5. **Highlight collocation gợi ý vào trong bài mẫu** (FE render thay Textarea readOnly)

Thiết kế đã được advisory GO (kongming 2026-08-15): giữ generation deps PARALLEL, không serialize. Evidence: `plans/reports/scout-260815-task1-guide-framework.md` (tất cả path:line đã re-verify trong session này).

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Task 1 guide sinh scaffold 4 kind mới: `t1-introduction`, `t1-overview` (visualType 4 dạng), `t1-body` x2 (dataGrouping + comparisonFocus) | P1 |
| 2 | Guide prompt type-aware theo 4 dạng đề, classify từ question text + image evidence (image input lenient) | P1 |
| 3 | Collocation suggestions task1 type-aware + cache versioned (COLLOCATION_PROMPT_VERSION gate) | P1 |
| 4 | Sample essay anchor sync với guide kind mới (bump IELTS_WRITING_FRAMEWORK_VERSION) | P1 |
| 5 | FE: renderer 3 kind mới + highlight collocation trong bài mẫu (readOnly mode) | P1 |
| 6 | Backwards compat: generic fallback FE giữ cho kind lạ; old cached docs parse OK | P1 |

## Scope Challenge (HOLD — giữ, không cắt)

| Item | Verdict | Lý do |
|------|---------|-------|
| 4 dạng đề classify bằng AI lúc generate guide (không thêm metadata field admin/crawler) | GIỮ (per design) | `no-change` vs `changes-over-time` không phân biệt được bằng metadata hiện có (scout §2); AI-classify từ text + image là pattern đã có (`ielts-writing-framework.ts:38`). Thêm metadata field = mở scope admin form + crawler + backfill — không owner-requested |
| Image input cho guide gen (lenient, không hard-require) | GIỮ (per design) | Sample essay đã có pattern multimodal; visualType classify cần image evidence khi có |
| Collocation gen giữ text-only (KHÔNG thêm image) | GIỮ (per design) | KISS — collocation chỉ cần type + prompt text; image là của guide/essay |
| Highlight trong bài mẫu = thay Textarea readOnly bằng rendered view tại chỗ | GIỮ (per design) | Tái dùng `createCollocationHighlightSegments` + `<mark>` pattern; không xây dialog/panel mới |
| Generic fallback FE giữ nguyên | GIỮ | Rolling deploy safety — FE fetch không zod-parse, kind lạ phải không crash |
| Thêm collocation metadata vẽ scollocation vào guide sections (như task2 body.collocations cũ) | CUT (không requested) | Collocation surface đã có endpoint riêng + panel riêng; guide chỉ cần hint viết |

## Validated Decisions (verified sources)

| Decision | Verified by |
|----------|-------------|
| Thêm kind mới vào discriminatedUnion là non-breaking cho FE đã ship | `packages/contracts/src/writing-question-contracts.ts:149-155` (union) + `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx:150-176,288-319` (kind-switch + generic fallback) |
| Bump GUIDE_SCHEMA_VERSION = lazy regenerate cả task1 lẫn task2 (task2 shape không đổi, regen same shape) | `apps/api/src/writing-questions/writing-guide.service.ts:100-107` (read gate áp chung); chi phí on-demand đã được chấp nhận (advisory) |
| Sample essay tự stale khi guide/collocation đổi (digest trong sourceHash) | `apps/api/src/ielts-writing-framework/sample-source-identity.ts:27-43` + re-check `apps/api/src/writing-questions/sample-essay-framework.service.ts:214-221` (file thuộc `writing-questions/`, KHÔNG phải `ielts-writing-framework/` — red-team F15); framework version bump là cơ chế chuẩn cho prompt change (`ielts-writing-framework.ts:3`) |
| Generation deps giữ PARALLEL (không serialize) + error isolation collocation | `apps/api/src/writing-questions/sample-essay-framework.service.ts:129-132` (`Promise.all`) — advisory GO giữ nguyên cấu trúc; red-team F4: catch lỗi collocation riêng để throw đơn lẻ không hủy essay (phase 3) |
| Collocation cache hiện KHÔNG versioned → phải thêm version gate, không có = cache cũ vĩnh viễn | `collocation.service.ts:17-20,58-67,71-75` |
| Type-aware prompt pattern substring `map`/`process` đã có sẵn để mirror | `apps/api/src/grading/grading-rewrite-prompt-builder.ts:135-149` + `normalizeWritingQuestionType` `ielts-writing-framework.ts:23-25` |
| `runValidatedWritingGeneration` nhận callModel callback linh hoạt — thêm image content part được | `writing-guide.service.ts:264-282` (callModel tự build request); sample essay đã làm `sample-essay-framework.service.ts:140-150` + builder `sample-essay-prompt-builder.ts:61-63` |
| Multimodal validate pattern (lenient cho guide: không có/invalid image → text-only) | `validateConfiguredMultimodalSource` usage `sample-essay-framework.service.ts:238-246` (export từ `multimodal-source-policy`) |
| Highlight infra tái dùng được — matcher chỉ đọc field `phrase` | `grading-collocation-highlight-segments.ts:33,36` — nhưng type cần widen vì `ImprovedEssayCollocation` đòi `phonetic`+`meaningVi` (`grading-contracts.ts:258-266`) trong khi `CollocationItem` chỉ có `phrase`+`meaning` (`collocation-contracts.ts:3-7`) |
| Collocation query FE cached, dùng chung không double-fetch | `apps/web/src/app/server-state-query-options.ts:208-221` (staleTime 30min, cùng queryKey `['collocations', questionId]`) |
| Test task1 prompt hiện có WILL BREAK khi đổi prompt | `apps/api/src/writing-questions/writing-guide-prompt-builder.test.ts:45-50` (assert `"kind": "generic"` + word-cap marker `'15'`; suite hiện 11 tests — red-team F15) — phase 2 phải update |
| **Task 1 introduction doctrine = ĐÚNG 1 CÂU paraphrase** (task2 introduction + overview giữ 2 câu) | Owner decision 2026-08-16 (red-team F7 + kongming checkpoint). 4 chỗ phải đổi đồng bộ ở phase 3: rubric `buildGenerationRules` — `TASK_1_SHARED_GENERATION_RULES` hiện "The introduction must contain exactly 2 sentences" (`apps/api/src/ielts-writing-framework/ielts-writing-framework.ts:14-21`, fn `:27`); structure validator `introduction_sentence_count` expected `'2'` áp mọi task (`ielts-writing-structure-validator.ts:97-101`); sample prompt task1 hard limit hiện "introduction and overview each need exactly 2 sentences" (`apps/api/src/writing-questions/sample-essay-prompt-builder.ts:24-29`); repair prompt `describeWritingStructureRepairs` case `introduction_sentence_count` hardcode 2 câu cho cả 2 task (`ielts-writing-framework.ts:72-73` — không sửa thì repair loop tự mâu thuẫn validator mới, kongming checkpoint 2026-08-16) |
| Test import version constants → tự xanh sau bump (không hardcode string) | `writing-guide.service.test.ts:4,80+`, `sample-essay.service.test.ts:4,47`, `packages/contracts/test/writing-question-contracts.test.ts:140-143` (format regex only) |

## Phases

| # | Phase | Status | Effort | Dependencies |
|---|-------|--------|--------|--------------|
| 1 | [Contracts: task1 guide kinds + version bumps](./phase-01-contracts-task1-guide-kinds-version-bumps.md) | Completed | 2h | — |
| 2 | [API guide: task1 scaffold prompt + parity + image input](./phase-02-api-guide-task1-scaffold-prompt-parity-image-input.md) | Completed | 4h | Phase 1 |
| 3 | [API collocation type-aware + versioned cache + sample anchor sync](./phase-03-api-collocation-type-aware-versioned-cache-sample-anchor-sync.md) | Completed | 3h | Phase 1 (2, 3 song song được — file không giao) |
| 4 | [FE: guide renderers + sample collocation highlight + verify](./phase-04-fe-guide-renderers-sample-collocation-highlight-verify.md) | Completed | 3h | Phase 1 (types); verify cuối cần 2+3 |

File ownership (red-team F15 bổ sung đủ): không có 2 phase CHẠY SONG SONG nào cùng sửa 1 file. Phase 2 (sau khi phase 1 land — sequential): `apps/api/src/writing-questions/writing-guide-*` + bump `GUIDE_SCHEMA_VERSION` → `'2026-08-15-v2'` trong `packages/contracts/src/writing-question-contracts.ts` (phase 1 đã sửa file này; không song song). Phase 3: `apps/api/src/writing-questions/collocation.service.ts` + `collocation.service.test.ts` (mới), `sample-essay-types.ts`, `sample-essay-prompt-builder.ts` + test của nó, `sample-essay-framework.service.ts` + test của nó (error isolation cascade), `apps/api/src/ielts-writing-framework/ielts-writing-framework.ts` + `ielts-writing-framework.test.ts`, `ielts-writing-structure-validator.ts` + `ielts-writing-structure-validator.test.ts`. Phase 4: `apps/web/src/app/components/**` + `apps/web/test/grading-collocation-highlight-segments.test.ts`. Phase 2 và phase 3 vẫn không giao file → song song được sau phase 1.

## Success Criteria

- [ ] Guide task1 mới sinh đúng 4 section đúng thứ tự `[t1-introduction, t1-overview, t1-body(Body 1), t1-body(Body 2)]` với `visualType` ∈ 4 giá trị enum (parity check chặn sai shape); paraphraseHint hướng dẫn paraphrase đề ĐÚNG 1 CÂU (doctrine 2026-08-16), hint fields không rỗng (`.min(1)`)
- [ ] Prompt task1 có per-type guidance matrix (overview + body split cho cả 4 dạng) + rubric inject + hard limits per-field
- [ ] Guide gen nhận image content part khi `imageUrl` hợp lệ; không có/invalid → text-only vẫn sinh được
- [ ] Collocation regen khi version mismatch; prompt task1 nhánh map/process/chart-fallback (static+trend examples)
- [ ] Sample essay prompt anchor theo kind mới (paraphraseHint/visualType+overviewHint/dataGrouping) + giữ floor ≥3 verbatim collocations; essay task1 introduction ĐÚNG 1 CÂU (rubric + validator + hard limit đổi ở phase 3 — doctrine 2026-08-16); collocation gen fail không hủy essay (error isolation)
- [ ] FE: 3 kind mới render đúng; kind lạ vẫn generic fallback; bài mẫu readOnly highlight collocation với tooltip `phrase — meaning`
- [ ] Toàn bộ test hiện có + mới xanh: `pnpm run typecheck`, `pnpm --filter @writebuddy/api test`, FE build pass
- [ ] Smoke 1 question task1: lazy regen cascade guide→essay, visualType đúng, highlight hiện

## Risks & Rollback

| Risk | L | I | Mitigation |
|------|---|---|-----------|
| Deploy phase 1-2 tách cửa sổ với phase 3 → essay regen ×2/question (essay version key đổi ở phase 3 + guide digest đổi ở phase 1 — cost model red-team F12) | M | M | Deploy phases 1-3 trong MỘT cửa sổ: land phase 1+2 cùng PR (mandatory), phase 3 ngay sau; prewarm CHỈ chạy sau khi cả 3 phase land |
| GUIDE bump làm TOÀN BỘ essay task2 stale, không chỉ guide regen (digest hash nguyên cached doc gồm cả `generatedAt` — `sample-source-identity.ts:27-43` red-team F12) | H | M | Task2 essay regen same-shape prompt, chất lượng giữ; tính vào cost regen burst — prewarm một đợt sau khi đủ 3 phase |
| Sau version gate, collocation endpoint đổi từ cache-forever-free sang paid-regen on first access — fan-out paid gen trên 3 public endpoint KHÔNG auth (writing-guide/collocations/sample-essay), chỉ có per-question in-flight dedupe + throttler 60/min/IP (red-team F9) | M | H | `writing-questions.controller.ts:54-100` + `app.module.ts:43-47`; **owner 2026-08-16: monitor-first — KHÔNG thêm throttle code phase 3**; theo dõi ai-usage-log volume sau deploy; nếu abuse: siết env `THROTTLE_LIMIT` (không deploy) hoặc PR sau thêm `@Throttle` riêng; prewarm một đợt sau khi đủ 3 phase land (owner-approved) |
| Thiếu collocation version gate = cache cũ type-unaware vĩnh viễn | M | H | Phase 3 code + test version gate regenerate bắt buộc; advisory nhấn mạnh |
| Model misclassify visualType (no-change vs changes-over-time) | M | M | Prompt yêu cầu classify từ question text + image evidence + guard single-time-point (phase 2: "single time point → MUST classify no-change"); parity chỉ chặn enum hợp lệ, sai semantics chấp nhận được (hint vẫn đúng ngữ cảnh phần lớn); eval sau nếu cần |
| FE nhận kind lạ (cache cũ chưa regen) | M | L | Generic fallback giữ nguyên trong AIGuide kind-switch |
| Bump IELTS_WRITING_FRAMEWORK_VERSION đổi label grading-rewrite (`grading-rewrite-generation.ts:143`) | H | L | Label-only, không gate cache; grader rewrite on-demand |

Rollback chung: revert commit per phase (mỗi phase độc lập về file). Deploy order 2 chiều FE/API đều an toàn: FE old + API new → kind mới rơi vào GenericSectionView (render section gần rỗng, không crash, `writing-guide-panel.tsx:288-319` wide-shape cast); FE new + API old → generic cũ render bình thường qua fallback. **Revert API code KHÔNG serve lại dữ liệu cũ ngay** (red-team F5): `sourceHash` digest tính từ doc HIỆN TẠI (`sample-source-identity.ts:33-42` hash writingGuide + collocationSuggestions cached) — sau revert, cached docs vẫn là digest mới → essay + collocation cũ stale → revert thực chất là MỘT ĐỢT LAZY REGEN TRẢ PHÍ trên first access (essay + collocation), guide read gate mismatch cũng tự regenerate (`writing-guide.service.ts:100-107`). Khuyến nghị chạy prewarm ngay sau revert để user không ăn regen burst. Xem chi tiết trong phase files.

## Red Team Review

Session — 2026-08-16 (3 reviewers, 15 findings). Owner duyệt APPLY TOÀN BỘ qua interview 2026-08-16, kèm doctrine chốt: **Task 1 introduction = ĐÚNG 1 CÂU paraphrase** (task2 introduction + overview giữ 2 câu).

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Deploy gap phase 1→2 bake generic-at-new-version vĩnh viễn | Critical | Accept | Phase 1+2 |
| 2 | Collocation prompt injection raw interpolation + cache poisoning | High | Accept | Phase 3 |
| 3 | z.string() claim non-empty SAI, hint rỗng persist vĩnh viễn | High | Accept | Phase 1 |
| 4 | Collocation throw hủy essay cascade, không serve-stale | High | Accept | Phase 3 |
| 5 | Rollback claim sai digest chain | High | Accept | plan.md + Phase 3 |
| 6 | 3 nguồn phân loại dạng đề độc lập phá đồng bộ | High | Accept | Phase 3 |
| 7 | Intro 1-câu vs rubric 2-câu mâu thuẫn | High | Accept (owner: đổi thành 1 câu) | Phase 2+3 |
| 8 | FE stale 30min highlight/essay lệch | High | Accept | Phase 4 |
| 9 | Paid-gen fan-out public endpoints sau version gate | High | Accept | plan.md + Phase 3 |
| 10 | Essay anchor raw JSON.stringify | Medium | Accept | Phase 3 |
| 11 | Matcher không word-boundary + phrase 1 từ | Medium | Accept | Phase 4 |
| 12 | Cost model đếm thiếu (essay ×2 + task2 cascade) | Medium | Accept | plan.md |
| 13 | Parity task1 strict hơn precedent, paid retry loop | Medium | Accept | Phase 2 |
| 14 | Thiếu guard single-time-point classify + web test gate | Medium | Accept | Phase 2+4 |
| 15 | Plan hygiene: dir path sai, test count sai, ownership list thiếu | Medium | Accept | plan.md |

### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, `phase-01-contracts-task1-guide-kinds-version-bumps.md`, `phase-02-api-guide-task1-scaffold-prompt-parity-image-input.md`, `phase-03-api-collocation-type-aware-versioned-cache-sample-anchor-sync.md`, `phase-04-fe-guide-renderers-sample-collocation-highlight-verify.md` (sau khi apply toàn bộ 15 findings).
- Decision deltas checked: (1) GUIDE_SCHEMA_VERSION phase 1 = `'2026-08-15-v1'` → phase 2 bump tiếp `'2026-08-15-v2'` (final); (2) task1 introduction doctrine = 1 câu (task2 + overview giữ 2 câu) xuyên suốt phase 2 scaffold + phase 3 rubric/validator/hard-limit/repair-prompt/anchor; (3) writing-guide-prompt-builder.test.ts = 11 tests; (4) sample-essay-framework.service.ts thuộc `apps/api/src/writing-questions/`; (5) ownership phase 3 mở rộng (validator + framework tests + sample-essay-framework.service.ts + sample-essay-types.ts); (6) rollback = lazy regen trả phí theo digest chain (không "serve lại essay cũ ngay"); (7) deploy phases 1-3 một cửa sổ, prewarm chỉ sau khi cả 3 phase land; (8) collocation serve-stale khi gen fail; (9) collocation type-aware đọc visualType từ guide trước, fallback question.type; (10) repair prompt `describeWritingStructureRepairs` task-aware + caller `grading-rewrite-prompt-builder.ts:280` truyền task (kongming checkpoint 2026-08-16, post-red-team).
- Reconciled stale references: mọi chỗ nói guide final version `'2026-08-15-v1'` sau phase 2 → `'2026-08-15-v2'`; "15 tests" → 11; intro task1 "2 câu"/"1-2 câu" → 1 câu (task2 giữ 2); "land phase 1+2 cùng PR tùy operator" → mandatory; rollback "serve lại essay cũ ngay" → lazy regen trả phí; rollout "prewarm optional" → prewarm bắt buộc sau khi 3 phase land.
- Unresolved contradictions: 0.

## Validation Log

### Session 1 — 2026-08-16 (interview, post red-team)

Verification pass skipped per guard: `## Red Team Review` đã tồn tại với verification evidence (3 reviewers, Standard tier, Fact Checker + Contract Verifier); không còn tag `[UNVERIFIED]`.

| # | Question | Owner answer | propagated |
|---|----------|--------------|------------|
| 1 | Intro task1 doctrine: giữ rubric 2 câu hay đổi thành 1 câu? | **Đổi thành 1 câu** — rubric + validator + hard limit + repair prompt task1 đồng bộ (4 lớp, phase 3) | Validated Decisions + Phase 2 scaffold + Phase 3 (đã apply trước interview qua red-team apply pass) |
| 2 | Apply toàn bộ 15 red-team findings? | **Apply hết** | Toàn plan (46 edits, sweep 0 contradictions) |
| 3 | Fan-out paid-gen F9: siết @Throttle riêng 3 endpoint ngay phase 3 hay monitor trước? | **Monitor trước** — không thêm throttle code trong phase 3; giữ throttler toàn cục 60/min/IP, theo dõi ai-usage-log volume sau deploy; nếu abuse: siết env `THROTTLE_LIMIT` (không cần deploy) hoặc PR sau thêm `@Throttle` riêng | plan.md risk row F9 + Phase 3 risk row |
| 4 | Regen burst policy: prewarm batch một đợt sau khi 3 phase land, hay lazy on-demand? | **Prewarm sau land** — chạy prewarm CLI một đợt ngay sau khi cả 3 phase land; user thật luôn thấy cache | plan.md Rollout note + Phase 3 risk row |

#### Whole-Plan Consistency Sweep (validation session 1)
- Files reread: plan.md + 4 phase files.
- Decision deltas checked: throttle "tùy chọn @Throttle" → quyết định owner monitor-first (không code throttle phase 3); prewarm "khuyến nghị" → owner-approved chính thức (bắt buộc chạy sau khi đủ 3 phase land).
- Reconciled stale references: 2 risk rows (plan.md F9 + Phase 3 F9) cập nhật wording theo quyết định owner; không còn chỗ nói "tùy chọn tighter @Throttle" như việc cần làm trong phase 3.
- Unresolved contradictions: 0.

## Cook Handoff Notes (kongming checkpoint 3, 2026-08-16)

- Deploy order: phase 1+2 land cùng PR (mandatory) → phase 3 ngay sau (không tách cửa sổ) → phase 4 FE có thể tách PR riêng (types stable sau phase 1). Prewarm CHỈ chạy sau khi cả 3 phase land — nhớ prewarm CLI cover cả task2 (GUIDE bump làm task2 guide + essay stale toàn bộ, không chỉ task1).
- Sau deploy, ai-usage-log volume tăng do regen burst (kể cả task2) là EXPECTED theo cost model trong Risks — không phải anomaly.
- Phase 2: `writing-guide-prompt-builder.test.ts:45-50` assertion `"kind": "generic"` + marker `'15'` sẽ break — đã liệt kê trong steps, chạy `pnpm --filter @writebuddy/api test` sau phase 2 là bắt buộc.
- Phase 3: error isolation collocation phải EXPLICIT (không dùng default `Promise.all` behavior) + test case collocation throw → essay vẫn sinh.
- Top 3 mitigations phải giữ nguyên khi implement: (a) collocation serve-stale khi gen fail; (b) intro doctrine 4 lớp đồng bộ; (c) deploy order 1+2 → 3 → prewarm.

## Cross-Plan Notes

- **`plans/260815-0911-admin-generate-review-ai-surfaces-before-publish`** (todo): bổ trợ — admin pre-publish QC cho 3 surface (guide/collocation/sample essay). Không block nhau nhưng CÙNG ĐỤNG file `apps/api/src/writing-questions/collocation.service.ts` + `apps/api/src/writing-questions/writing-guide.service.ts` — ai land sau rebase (red-team F15 nhắc). Khuyến nghị chạy sau plan này để QC regen cascade.
- **`plans/260723-1201`** (in-progress, phase 4 eval grading): không conflict — plan này không đụng grading eval/feedback prompts. Ngoại lệ duy nhất: phase 3 sửa 1 dòng caller `apps/api/src/grading/grading-rewrite-prompt-builder.ts:280` (truyền task vào `describeWritingStructureRepairs` — doctrine intro 1 câu), không đổi hành vi grading khác.
- Rollout: deploy phases 1-3 MỘT cửa sổ (land phase 1+2 cùng PR — mandatory); prewarm KHÔNG còn optional — CHỈ chạy sau khi cả 3 phase land (tránh bake generic vào version mới + tránh fan-out paid regen trên public endpoints). First access per question sau prewarm = serve cached.

## Unresolved Questions

Không còn — 2 unresolved của scout (AI-classify vs metadata field; highlight surface thay Textarea hay dialog) đã được design + advisory GO chốt: AI-classify tại generate-time, thay Textarea readOnly bằng rendered view.
