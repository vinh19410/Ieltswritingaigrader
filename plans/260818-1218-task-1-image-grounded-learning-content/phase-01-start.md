---
phase: 1
title: "Visual inventory service"
status: completed
priority: P1
effort: "4h"
dependencies: []
---

# Phase 1: Visual inventory service

## Overview

Thêm 1 service vision-only: fetch bytes → SHA-256 + dataUrl → luna JSON inventory → persist `visualInventory` trên `writing_questions`. Chưa wire 3 surface. T2 không gọi.

## Requirements

- Functional: schema đóng — `visualType` = `no-change|changes-over-time|map|process` (reuse enum ý `task1VisualTypeSchema` tại `packages/contracts/src/writing-question-contracts.ts:140`, **không** export inventory ra public contracts). `features[]` bắt buộc, mỗi item `label` (transcribe verbatim), optional `position` / `timePoint` / `from` / `to`, `change` ∈ `appear|disappear|convert|unchanged`. `notes?` qualitative. `imageContentHash`, `imageUrl` (canonical), `generatedAt`, `version` = `VISUAL_INVENTORY_SCHEMA_VERSION` (`2026-08-18-v1` — **không** phải 3 global learning versions).
- Functional: parse fail nếu `features` rỗng **hoặc** mọi label generic (exact, case-insensitive, trim): `building`, `area`, `place`, `feature`, `location`, `structure`, `item`, `thing`, `object`, `region`, `facility`, `zone`. Fail nếu `notes` dính figure — reuse `overviewContainsSpecificFigures` (`ielts-writing-overview-figure-lint.ts:19-22`). Issue codes: `empty_features` / `generic_features` / `invented_figures` / `invalid_json`. 1 repair qua `runValidatedWritingGeneration` (`validated-writing-generation.ts:58`).
- Functional: vision = `createGradingOpenAiClient` + `resolveModelForTask('task1')` + `OPENAI_API_KEY` / `OPENAI_BASE_URL` (`grading-openai-runtime.ts:26-40`). Gửi `dataUrl` như rewrite (`grading-rewrite-generation.ts:86-90`). **Không** `buildLearningContentCompletionParams` (official flatten mất pixels — `learning-content-completion-params.ts:33-35,55-56`).
- Functional: bytes qua `resolveQuestionVisualContentIdentity` (`question-visual-content-identity.ts:22-76`) + cùng policy rewrite (`SAMPLE_ESSAY_IMAGE_HOSTS`, default `cms.youpass.vn`, `R2_PUBLIC_URL` — `grading-rewrite-source.ts:40-44`). Inject `QuestionVisualContentResolver` để test. **Không** import `GradingModule`. Import file helper thuần. Không fork-copy.
- Functional: missing/invalid bytes → throw `'Missing or invalid Task 1 visual'` (cùng semantics `sample-essay-framework.service.ts:216`). Fail-closed. Không persist rỗng.
- Functional: in-flight `Map<questionId, Promise>` như guide (`writing-guide.service.ts:73,266-279`). Process-local only — không claim multi-replica. CAS persist: `imageUrl` vẫn khớp + (`visualInventory` absent **hoặc** (`imageContentHash` === hash lúc start **và** `generatedAt` === start)). **Cấm** `hash === live` cho phép writer chậm đè inventory mới (H1 đè H2). `matchedCount !== 1` → **re-read** `findOne`; nếu `isCurrentTask1VisualInventory` thì return cached. Chỉ throw `'Question source changed during generation'` khi re-read không current.
- Functional: persist inventory **mới** **không** `$unset` G/C/E trên public GET. Stamp miss (lock 6) đủ để sibling không `current`. `$unset` siblings chỉ admin/force **sau** surface mới persist thành công. Reuse hash+version current **không** `$unset`.
- Functional: reuse inventory khi persisted `version` current **và** `imageContentHash` === live bytes (sau re-fetch trên generate/force). `isCurrentTask1VisualInventory` so **canonical** `imageUrl` (cùng `new URL().toString()` / policy normalize) với persisted — không so raw string (red-team #24). `force=true` → re-fetch; hash+version match vẫn reuse (không re-vision 3 lần khi admin force G rồi C rồi E). Hash mismatch / version lệch / URL đổi → re-vision.
- Functional: Task 2 caller không tồn tại phase này. `getOrGenerate` no-op/throw nếu `task !== 'task1'` — service chỉ dành T1.
- Non-functional: không public field. Không đụng 3 version constants. Không sửa 3 learning services (P2).
- Tests (bắt buộc): empty features fail; all-generic labels fail; same-URL-new-bytes đổi hash → re-vision; allowlist reject (private host / non-image) throw fail-closed; hash+version match → 0 vision call; mixed-case host URL vẫn HIT; CAS loser re-read trả cached; 1 vision call `logUsageAsync` `type === 'task1_visual_inventory'` (cấm copy `'writing_guide'`).

## Architecture

```text
T1 generate inventory (không phải public GET hit)
  question.imageUrl
    → validateConfiguredMultimodalSource
    → resolveQuestionVisualContentIdentity  → { contentHash, dataUrl, url }
    → miss bytes: THROW 'Missing or invalid Task 1 visual'
    → hit persist + version + contentHash===live: return cached (0 luna)
    → else: luna vision (dataUrl parts, max_completion_tokens ~2k, json_object)
            → parse + 1 repair
            → CAS $set writing_questions.visualInventory
```

Data in: `imageUrl` string. Transform: bytes → hash+dataUrl → JSON features. Data out: persisted `visualInventory` (internal).

Prompt vision (system): transcribe **mọi** label nhìn thấy; cấm bịa (warehouse/kiln/visitor centre không có trên ảnh); cấm số liệu; map dùng `appear|disappear|convert|unchanged`; features không generic.

Log usage: thêm `task1_visual_inventory` vào `AiUsageType` (`ai-usage-log.types.ts:3-10`). 1 paid call mới — cần type riêng để cost-track. Không log nhầm `writing_guide`.

## Related Code Files

- Create: `apps/api/src/writing-questions/task1-visual-inventory.ts` — types, zod/parse, `VISUAL_INVENTORY_SCHEMA_VERSION`, `isCurrentTask1VisualInventory(doc)`, `serializeVisualInventoryForPrompt(inv)` (JSON features+type+notes, không hash).
- Create: `apps/api/src/writing-questions/task1-visual-inventory.test.ts`
- Create: `apps/api/src/writing-questions/task1-visual-inventory.service.ts`
- Create: `apps/api/src/writing-questions/task1-visual-inventory.service.test.ts`
- Modify: `apps/api/src/writing-questions/writing-questions.module.ts:14-21` — thêm provider; export nếu P2 inject (export).
- Modify: `apps/api/src/ai-usage-log/ai-usage-log.types.ts:3-10` — union member mới.
- Reuse no-edit: `question-visual-content-identity.ts`, `multimodal-source-policy.ts`, `grading-openai-runtime.ts`, `validated-writing-generation.ts`, `ielts-writing-overview-figure-lint.ts`.
- Do not: 3 learning services, prompt builders, `sample-source-identity.ts`, public contracts, `GUIDE_SCHEMA_VERSION` / colloc / framework versions, admin controllers, web.

File ownership P1: các file Create + module + usage type. Không đụng `writing-guide.service.ts`.

## Implementation Steps

1. Schema + parse + `isCurrentTask1VisualInventory`: true khi `task==='task1'` và inventory.version match và **canonical** `imageUrl` (policy/`new URL().toString()`) === persisted canonical và `imageContentHash` non-empty và parse features OK. T2 / missing → false.
2. Service constructor: `ConfigService` + `Db` + `AiUsageLogService`. Client grading (`OPENAI_*`), không learning runtime. Optional injected resolver default `resolveQuestionVisualContentIdentity`.
3. `getOrGenerate(question, options?)`: reject non-T1. In-flight dedupe theo `question._id`. `force` chờ in-flight cũ rồi chạy mới — nhưng reuse nếu live hash+version current (xem Requirements).
4. Fetch policy giống `grading-rewrite-source.ts:40-44`. Undefined visual → throw.
5. Vision messages: system + user parts `[text, {type:'image_url', image_url:{url: dataUrl}}]`. `max_completion_tokens` 2000. `response_format: json_object`. Validate parse. Repair 1.
6. Persist CAS `$set visualInventory` **only**. Không `$unset` G/C/E trên path này. Reuse current hash: return, 0 write. CAS miss → re-read current hoặc throw.
7. Tests stub `fetch` / resolver + stub `openai.chat.completions.create`. Cover Requirements + type log + mixed-case URL + CAS re-read.

## Success Criteria

- [ ] Persist shape đúng; version inventory độc lập 3 global stamps
- [ ] Empty / generic features không persist; 1 repair rồi throw
- [ ] Same URL, bytes mới → contentHash khác → re-vision
- [ ] Allowlist fail → throw, 0 persist
- [ ] Hash match → 0 luna
- [ ] Không import `GradingModule`; không sửa 3 learning services
- [ ] `pnpm --filter @writebuddy/api` test file inventory + typecheck

## Risk Assessment

| Risk | L×I | Mitigation | Rollback |
|---|---|---|---|
| Luna chậm/$$ cho caption | M×M | JSON ngắn, 2k tokens, 1 repair. HOLD-SCOPE TASK1 model | Tắt caller (P2 chưa wire) |
| Identity helper đổi grading | L×L | Import thuần, không sửa file | Revert file mới |
| Usage type mới quên pricing | L×L | Unknown model cost 0 đã có; type chỉ classify | Xóa union member |

P1 rollback: xóa provider; `$unset visualInventory` nếu đã persist trên dev. Prod chưa gọi.
