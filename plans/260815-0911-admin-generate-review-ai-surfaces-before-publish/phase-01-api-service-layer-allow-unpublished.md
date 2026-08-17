---
phase: 1
title: "API: service layer — allowUnpublished + dedupe + force + surface flags"
status: pending
priority: P1
effort: "1d"
dependencies: []
---

# Phase 1: API service layer — allowUnpublished + dedupe + force + surface flags

## Overview
Nới 3 AI service để nhận option `{ allowUnpublished: boolean }` (mặc định false — public paths giữ nguyên), thêm in-flight dedupe cho CollocationService, thêm force-regenerate, và expose surface-cached flags trong admin list response (essay flag check sourceHash validity). Contracts cập nhật theo.

## Requirements
- Functional:
  - `getOrGenerateGuide(questionId, options?)`, `getOrGenerateSuggestions(questionId, options?)`, `getOrGenerateSampleEssay(questionId, options?)`, `generateOnDemand(questionId, version, options?)` — khi `options.allowUnpublished === true`, bỏ điều kiện `status: 'published'` khỏi **cả read filter lẫn cache-write update filter**.
  - Option object còn mang `operatorUserId?: string` (spend attribution — Finding 12) và `force?: boolean`.
  - **Danh sách TẤT CẢ filter sites phải thread** (enum đầy đủ, không được bỏ sót — Finding 2, bỏ sót `:135` khiến draft essay gen spend 2 AI calls deps rồi throw):
    - Guide: read `writing-guide.service.ts:93`, `:130`; write `:317`
    - Collocations: read `collocation.service.ts:54`; write `:73`
    - Essay framework: read `sample-essay-framework.service.ts:122` VÀ **`:135` (re-read sau deps — hay bị bỏ sót)**; write `:192`
  - CollocationService: in-flight dedupe Map keyed `questionId`, pattern copy từ `writing-guide.service.ts:65` (delete trong `finally`).
  - Force-regenerate: **bypass in-flight dedupe** — delete in-flight entry cho question TRƯỚC, rồi `$unset` cache field, rồi generate lại (Finding 5: key Map không encode force → không bypass thì force trả nội dung pre-force). Essay force unset `sampleEssayFrameworks.{version}` entry hiện tại.
  - Write-result check (Finding 6): guide + collocation cache-write phải check `matchedCount !== 1` → throw (align precedent essay `sample-essay-framework.service.ts:208-210`) — chống phantom success khi status flip giữa chừng mất kết quả paid. Write filter mirror read filter (allowUnpublished → bỏ status khỏi cả write).
  - Essay write-guard mở rộng (Finding 7): filter write thêm điều kiện subdocument `writingGuide` + `collocationSuggestions` bằng với lúc đọc (BSON equality) — digest là input của sourceHash (`sample-source-identity.ts:39-40`) nên guide/collocation regen giữa chừng phải làm write fail theo semantics throw hiện có, không lưu essay stale-hash.
  - Surface flags trong admin list/detail response — **đúng predicate mà public read path dùng** (Findings 3+4, tránh badge ✓ trên cache public sẽ regenerate):
    - `hasWritingGuide = !!doc.writingGuide && doc.writingGuide.version === GUIDE_SCHEMA_VERSION && isCachedWritingGuideCurrent(doc.task, doc.writingGuide.sections)` (cùng public `isFreshGuide` — version **và** parse; không version-only)
    - `hasCollocations = !!doc.collocationSuggestions && toCurrentCollocationGroups(doc) !== null` (public gate `collocation.service.ts:58-67`)
    - `hasSampleEssay`: pin entry theo `IELTS_WRITING_FRAMEWORK_VERSION` (`sample-essay.service.ts:34-35` là pattern đúng), validity = hash match — **reuse/xuất khẩu 1 helper `currentEntry` duy nhất** thay vì copy thứ 3 (đã có 2 bản private `sample-essay.service.ts:50-54`, `sample-essay-framework.service.ts:214-221`); tính thêm `|| legacy sampleEssay presence` (Finding 11 — legacy vẫn được public serve qua fallback `:41-46`)
- Non-functional:
  - `updatedAt`: các đường generation write hiện tại đã KHÔNG `$set updatedAt` (verified `writing-guide.service.ts:316-323`, `collocation.service.ts:72-75`, `sample-essay-framework.service.ts:189-207`) — giữ nguyên như một **regression-guard test assertion** (không introducing bump); admin list sort là `createdAt: -1` (`admin-writing-questions.service.ts:152`) nên không liên quan sort.

## Architecture
Option object thêm vào cuối signature, optional, không thay đổi call sites hiện có (CLI prewarm, public controller, `Promise.all` deps trong essay). Admin controller (phase 2) là call site duy nhất truyền `allowUnpublished: true`. Filter pattern:

```ts
const filter: Filter<WritingQuestionDocument> = { _id: objectId };
if (!options?.allowUnpublished) filter.status = PUBLIC_WRITING_QUESTION_STATUS;
```

## Related Code Files
- Modify: `apps/api/src/writing-questions/writing-guide.service.ts`
- Modify: `apps/api/src/writing-questions/collocation.service.ts`
- Modify: `apps/api/src/writing-questions/sample-essay.service.ts`
- Modify: `apps/api/src/writing-questions/sample-essay-framework.service.ts`
- Modify: `apps/api/src/admin/admin-writing-questions.service.ts` (toResponse module-level `:477` + flags; **mở rộng `AdminWritingQuestionDocument` `:57-79` thêm 3 cache fields** — Finding 15)
- Modify: `packages/contracts/src/admin-writing-questions-contracts.ts` (3 flag fields vào `adminWritingQuestionResponseSchema` `:30`)

## Implementation Steps
1. Contracts: thêm 3 boolean flags vào `adminWritingQuestionResponseSchema`.
2. WritingGuideService: thread option qua getOrGenerateGuide + helpers read/write (đủ 3 filter sites); thêm force path (bypass in-flight → unset → generate); write check matchedCount.
3. CollocationService: thread option; thêm in-flight dedupe Map; force path; write check matchedCount.
4. SampleEssayService + SampleEssayFrameworkService: thread option qua `getOrGenerateSampleEssay` → `generateOnDemand` (đủ filter sites kể cả re-read `:135`) → dep get-or-generate calls (`:129-132`, deps kế thừa `allowUnpublished` + `operatorUserId`); xuất khẩu helper `currentEntry` dùng chung; force path (delete in-flight key `${questionId}:${version}` → unset entry → generate); write-guard thêm điều kiện equality `writingGuide` + `collocationSuggestions`.
5. AdminWritingQuestionsService: compute 3 flags theo predicate ở Requirements (cần full doc — không projection mới).
6. Usage log: các đường generate nhận `operatorUserId` từ option, log `userId: operatorUserId ?? 'system'` (thay hardcode `'system'` — `writing-guide.service.ts:298`, `collocation.service.ts:97,116`, `sample-essay-framework.service.ts:168`).
7. Tests:
   - allowUnpublished: draft → generate 3 surface OK, **cả 3 cache field persisted** (bắt lỗi bỏ sót filter `:135`); không option → draft bị filter như cũ.
   - Dedupe collocations: 2 call đồng thời → 1 model call.
   - Force: bypass in-flight (force khi lazy-gen đang in-flight trả nội dung MỚI); essay entry mới cùng version; guide regen → `hasSampleEssay` false (hash stale).
   - Write-guard: flip status mid-gen (mock) → matchedCount 0 → throw, không phantom 200; essay write khi guide đổi giữa chừng → throw.
   - Flags: presence vs validity (guide sai version → false; collocations unparseable → false; essay stale-hash → false; legacy `sampleEssay` → true).
   - Regression guard: generation writes không set `updatedAt`.

## Success Criteria
- [ ] Đủ option threading mọi filter site đã enumerate, default hành vi cũ (test cũ green không sửa)
- [ ] Collocation dedupe test pass (1 model call cho 2 concurrent)
- [ ] Force-regen bypass in-flight + unset + regen; essay hash-cascade được test chứng minh
- [ ] Write-result check + essay digest guard có test
- [ ] Flags đúng public predicate (kể cả legacy essay); `currentEntry` dùng chung 1 bản
- [ ] Usage log ghi operator userId khi có
- [ ] `pnpm --filter @writebuddy/api test` green; typecheck clean

## Risk Assessment
- Bỏ sót filter site khi thread → mitigate: enum sites ở Requirements là checklist implement + test "draft gen 3 surface persisted" bắt mọi sót. Signal: generate trả data nhưng GET review null, hoặc essay throw sau khi deps spend.
- `createSampleSourceHash` cần field shape chính xác của doc thô — list query giữ full doc như hiện tại (chỉ thêm compute, không projection mới).
- Essay write-guard mở rộng có thể quá chặt với self-heal flows (deps tự regen trong cùng essay request làm digest đổi giữa read và write) — nếu test bắt false-positive: nới lỏng bằng cách re-read doc ngay trước write rồi so digest trong JS thay vì filter Mongo (giữ nguyên semantics throw).
