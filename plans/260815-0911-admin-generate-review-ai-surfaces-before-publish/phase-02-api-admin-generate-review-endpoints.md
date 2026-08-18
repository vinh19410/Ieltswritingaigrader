---
phase: 2
title: "API: admin generate + review endpoints"
status: pending
priority: P1
effort: "0.5d"
dependencies: [1]
---

# Phase 2: API admin generate endpoints only

## Overview
**3 POST generate only** (`?force=true`) trên `AdminWritingQuestionsController`, gọi service với `allowUnpublished: true`. Precedent `POST /admin/questions/:id/remove-watermark` (`admin-writing-questions.controller.ts:207`).

**Cấm thêm GET surface.** 3 GET `.../writing-guide|collocations|sample-essay` thuộc plan `260817-1012-…` (`AdminQuestionLearningContentService`). Stale-parseable = **200 + `validity`**, không 404-on-stale. Phase này **không** đụng handler GET đó.

## Requirements
- Functional:
  - `POST /admin/questions/:id/generate-writing-guide|generate-collocations|generate-sample-essay?force=true|false` — get-or-generate; `force=true` → force path. HttpCode 200. **Essay gọi `generateOnDemand` trực tiếp** (không `getOrGenerateSampleEssay` — wrapper trả legacy 200). Gen fail → 5xx. **Archived → 409**, 0 OpenAI.
  - **Cấm** thêm/sửa 3 GET. Xóa nhánh "tạm 404 nếu 260817 chưa merge" — GET đã ship `:135-148`.
  - POST **map** sang `AdminWritingGuideSurfaceResponse` / `AdminCollocationsSurfaceResponse` / `AdminSampleEssaySurfaceResponse` (`validity: 'current'`; essay `source: 'framework'`). Cấm trả raw `GeneratedEntry` / public shape thiếu `validity`. Reuse mapper 260817 (`admin-question-learning-content.service.ts:85-130`) hoặc gọi lại GET mapper sau persist.
  - Essay POST **409** nếu guide (và collocations nếu bắt buộc current cho essay) chưa current — không tự sinh deps trong cùng request.
  - **Module wiring (Finding 1 — Critical):** `WritingQuestionsModule` export hiện tại **THIẾU `CollocationService`** (`writing-questions.module.ts:22` — có SampleEssay/Framework/WritingQuestions/WritingGuide/Prewarm). Bắt buộc: thêm `CollocationService` vào `exports`, `AdminModule` **import `WritingQuestionsModule`**, **TUYỆT ĐỐI không re-provide** service AI trong AdminModule. Comment #216 `admin.module.ts:27-30` ("Do NOT import WritingQuestionsModule") chỉ bảo vệ GET/PATCH 0-AI — **cập nhật comment**: POST generate được phép import module; **giữ** `AdminQuestionLearningContentService` (GET/PATCH vẫn 0-AI). Precedent duplicate-provider `IMAGE_PIPELINE_FACTORY` (`admin.module.ts:32-51`) KHÔNG áp dụng cho 3 AI service.
  - Spend attribution: `@UserId()` (đã có trên admin controller) → `operatorUserId`. Không đọc `req.userId`.
- Non-functional:
  - Guard: 3 POST sau `@UseGuards(AuthGuard, AdminGuard)`.
  - Throttle `@Throttle({ default: { limit: 2, ttl: 60000 } })` trên **3 POST**, tracker **userId** (không IP). Process-local — không claim fleet-wide. Thêm 3 tên vào `HANDLER_NAMES` (`admin-writing-questions.controller.guard-wiring.test.ts:10-28`).

## Architecture
Controller mỏng: parse param + query, delegate service với `{ allowUnpublished: true, operatorUserId, force }`, map response. Validate id qua ObjectId transform pattern hiện có (`requireObjectId`). Force semantics: `force === 'true'` → force path; else get-or-generate.

## Related Code Files
- Modify: `apps/api/src/admin/admin-writing-questions.controller.ts` (3 POST generate + throttle; **không** thêm GET)
- Modify: `apps/api/src/admin/admin.module.ts` (import `WritingQuestionsModule`)
- Modify: `apps/api/src/writing-questions/writing-questions.module.ts` (**thêm `CollocationService` vào `exports`** — Finding 1)
- Modify (nếu cần): `packages/contracts/src/admin-writing-questions-contracts.ts` — chỉ khi thêm request schema cho force query (query đơn giản `force?: 'true'|'false'` có thể parse trực tiếp, ưu tiên không thêm schema)

## Implementation Steps
1. `writing-questions.module.ts`: thêm `CollocationService` vào exports; `admin.module.ts`: import `WritingQuestionsModule` (không providers mới).
2. Thêm **3 POST** generate route (param id, query force, capture operatorUserId, gọi service với `allowUnpublished: true`, trả surface response; essay propagate lỗi generation).
3. **Không** thêm/sửa GET. Đảo test `admin-question-learning-content.service.test.ts:212-224`: **phải** import `WritingQuestionsModule`, **cấm** re-provide 3 AI service.
4. Guard wiring: +3 POST names + throttle 3 POST. `toResponse`/create/update/getById/removeWatermark/setStatus vẫn compile với 3 flag (`admin-writing-questions.service.ts` callers `:191,:248,:308,:329,:427,:529`).
5. Tests:
   - POST draft → 200 + `validity: 'current'` + cache persisted; public GET cùng id 404 + 0 OpenAI; archived 409 + 0 OpenAI; essay khi guide empty → 409; `?force=true` không serve-stale; essay gen fail → 5xx không legacy; không admin → 403.
   - DI: 1 instance `CollocationService` qua 2 module.

## Success Criteria
- [x] 3 POST generate đúng spec, guard + throttle
- [x] Không thêm/đổi GET surface; không 404-on-stale
- [x] Draft generate xong public endpoint vẫn 404 (integration test hoặc smoke)
- [x] Một instance duy nhất mỗi service qua 2 module (test chứng minh)
- [x] `pnpm --filter @writebuddy/api test` green; typecheck clean

## Risk Assessment
- Essay lạnh: POST 409 nếu G/C chưa current (phase 5 disable nút). Không tự sinh deps.
- Re-provide: đảo test 260817 + DI same-instance test.
