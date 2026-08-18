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
  - **Danh sách TẤT CẢ filter sites phải thread** (enum HEAD 2026-08-17 — không dùng số dòng Aug 15). Bỏ sót re-read sau deps khiến draft essay gen spend 2 AI calls rồi throw:
    - Guide serve/prewarm-one: read `writing-guide.service.ts:93-96`, `:133-136`; write `:347-349`
    - Collocations serve/prewarm-one/re-read: read `collocation.service.ts:72-75`, `:111-114`, `:126-127`; write `:169-171`
    - Essay serve: read `sample-essay.service.ts:29-32`
    - Essay framework generate + re-read sau deps: read `sample-essay-framework.service.ts:140` VÀ **`:165`**; write `:236-239`
    - **KHÔNG thread** (giữ published-only): guide sweep `:171`, essay framework sweep `:94`, public `writing-questions.service.ts:37,75`, prewarm CLI `learning-content-prewarm.service.ts:187`
  - CollocationService: **reuse** `inFlight` đã có (`collocation.service.ts:46,146-155`) — **cấm** thêm Map thứ 2. Force bypass (HEAD chưa có force). `finally` **identity-guard**: chỉ `delete` khi `inFlight.get(key) === promise`.
  - Force: không return existing; replace map entry; `$unset` rồi generate. Essay force unset `sampleEssayFrameworks.{version}`. Identity-guard trên 3 Map hiện có (`writing-guide.service.ts:262-268`, `collocation.service.ts:146-155`, `sample-essay-framework.service.ts:83-87`). **Orphan write:** sau `$unset`, persist filter phải fail nếu field đã bị run khác ghi — guide/collocations: write chỉ khi field **absent** (hoặc token generation); essay: giữ CAS. Test: orphan `updateOne` → `matchedCount === 0`.
  - Write-result check: guide + collocation `matchedCount !== 1` → throw (`sample-essay-framework.service.ts:261-263`).
  - **Status khi `allowUnpublished`:** bỏ `status: published` nhưng **vẫn** `status ∈ {draft, published}` trên read+write. Archived → not found / 409, 0 OpenAI.
  - Essay write-guard: **GIỮ** CAS `sourceHash`+`generatedAt` (#216). **CẤM** BSON equality nguồn. **Stale-hash same-version:** nếu entry tồn tại nhưng `sourceHash !== createSampleSourceHash(doc)` → `$unset` entry **trước** AI, rồi persist nhánh `$exists:false`. Không unset thì CAS `H_new+G_old` miss → throw sau spend.
  - Admin/force collocations: **tắt serve-stale** (`collocation.service.ts:175-190`); AI fail → throw, không 200 groups cũ.
  - Surface flags — badge = public **không** gọi `generateOnDemand`. **Giữ** `submissionCount`. Document đã có 3 cache fields (`admin-writing-questions.service.ts:91-101`) — không "mở rộng document", chỉ compute flags trong `toResponse` (`:561`).
    - `hasWritingGuide` = `isFreshGuide` (version + parse)
    - `hasCollocations` = `version === COLLOCATION_PROMPT_VERSION` **và** parse-valid
    - `hasSampleEssay` = `currentEntry` hash+normalize only (`sample-essay.service.ts:36-37,78-90`). **Không** OR legacy — public **luôn** `generateOnDemand` trước fallback (`:36-61`). GET vẫn 200+`validity:legacy`.
  - Usage log: `userId: options.operatorUserId ?? 'system'` tại site thật: guide `:328`, colloc `:213,:229`, essay `:210`. Admin luôn truyền `@UserId()`.
- Non-functional:
  - `updatedAt`: các đường generation write hiện tại đã KHÔNG `$set updatedAt` (verified `writing-guide.service.ts:316-323`, `collocation.service.ts:72-75`, `sample-essay-framework.service.ts:189-207`) — giữ nguyên như một **regression-guard test assertion** (không introducing bump); admin list sort là `createdAt: -1` (`admin-writing-questions.service.ts:152`) nên không liên quan sort.

## Architecture
Option object thêm vào cuối signature, optional, không thay đổi call sites hiện có (CLI prewarm, public controller, `Promise.all` deps trong essay). Admin controller (phase 2) là call site duy nhất truyền `allowUnpublished: true`. Filter pattern:

```ts
const filter: Filter<WritingQuestionDocument> = { _id: objectId };
if (options?.allowUnpublished) filter.status = { $in: ['draft', 'published'] };
else filter.status = PUBLIC_WRITING_QUESTION_STATUS;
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
3. CollocationService: thread option trên Map **hiện có**; force path + tắt serve-stale khi force/admin; write check matchedCount + write-when-absent sau unset.
4. Thread `generateOnDemand(id, version, options)` — **không** chỉ thread wrapper public. Deps `:152-154` inherit options. Re-read `:165`. Stale-hash → unset trước AI. **Giữ** CAS. Public `getOrGenerateSampleEssay` / prewarm **không** truyền options.
5. `toResponse` (`:561`): 3 flags; cập nhật `baseResponse` + `admin-writing-questions-type-contracts.test.ts` + `admin-question-learning-content-contracts.test.ts`. Giữ `submissionCount`.
6. Usage log site thật: `:328` / `:213,:229` / `:210`.
7. Tests:
   - allowUnpublished: draft → generate 3 surface OK, **cả 3 cache field persisted** (bắt lỗi bỏ sót filter `:165`); không option → draft bị filter như cũ.
   - Dedupe collocations: 2 call đồng thời → 1 model call.
   - Force: bypass in-flight (force khi lazy-gen đang in-flight trả nội dung MỚI); essay entry mới cùng version; guide regen → `hasSampleEssay` false (hash stale).
   - Write-guard: flip status mid-gen (mock) → matchedCount 0 → throw, không phantom 200; essay write khi guide đổi giữa chừng → throw.
   - Flags: presence vs validity (guide sai version → false; collocations unparseable → false; essay stale-hash → false; legacy `sampleEssay` → true).
   - Regression guard: generation writes không set `updatedAt`.

## Success Criteria
- [x] Đủ option threading mọi filter site đã enumerate, default hành vi cũ (test cũ green không sửa)
- [x] Collocation dedupe test pass (1 model call cho 2 concurrent)
- [x] Force-regen bypass in-flight + unset + regen; essay hash-cascade được test chứng minh
- [x] Write-result check (guide/collocations matchedCount) + essay CAS `sourceHash`+`generatedAt` vẫn fail khi admin PATCH giữa chừng; identity-guard có test force-vs-orphan
- [x] Flags đúng public spend predicate (`hasSampleEssay` = currentEntry only); `currentEntry` dùng chung 1 bản; archived 0 spend
- [x] Usage log ghi operator userId khi có
- [x] `pnpm --filter @writebuddy/api test` green; typecheck clean

## Risk Assessment
- Bỏ sót filter site khi thread → mitigate: enum sites ở Requirements là checklist implement + test "draft gen 3 surface persisted" bắt mọi sót. Signal: generate trả data nhưng GET review null, hoặc essay throw sau khi deps spend.
- `createSampleSourceHash` cần field shape chính xác của doc thô — list query giữ full doc như hiện tại (chỉ thêm compute, không projection mới).
- Essay write-guard mở rộng có thể quá chặt với self-heal flows (deps tự regen trong cùng essay request làm digest đổi giữa read và write) — nếu test bắt false-positive: nới lỏng bằng cách re-read doc ngay trước write rồi so digest trong JS thay vì filter Mongo (giữ nguyên semantics throw).
