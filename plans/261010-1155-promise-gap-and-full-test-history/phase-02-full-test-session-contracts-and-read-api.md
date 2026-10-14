---
phase: 2
title: "Contracts + read API Full Test sessions"
status: pending
priority: P1
effort: "1d 2h"
dependencies: []
---

# Phase 2: Contracts + read API Full Test sessions

## Goal

Server dựng lại được một lần thi Full Test (cặp Task 1 + Task 2 + overall band) chỉ từ Mongo, qua `GET /full-test-sessions/:id` và `GET /full-test-sessions`, owner-scoped. Gom issue #121, #122, #125.

## Evidence

- `apps/api/src/grading/full-test-session.service.ts`: `create()` lưu `{userId, task1SubmissionId, task2SubmissionId, createdAt}`, `findOwned(userId, id)` scope userId; index `{userId:1, createdAt:-1}` đã có.
- `apps/api/src/grading/grading.controller.ts:86-99`: `submissionIdOf()` trả `null` cho cả no_response lẫn task vắng; `bandOfTask()` coi no_response = 0, vắng = null. `persistFullTestSession` (dòng ~258) gọi `create` cho cả `completed` và `partial` (task2 = null).
- → Từ doc hiện tại không phân biệt được no_response (band 0) với Task 2 lỗi (không overall). Cần lưu outcome.
- `apps/api/src/submissions/submission-query-helpers.ts`: `getSubmissionForUser(db, userId, id)` trả `SubmissionDetail`, ném `NotFoundException` khi không thấy.
- `packages/contracts/src/submission-history-contracts.ts`: `submissionDetailSchema`, `paginatedResponseSchema`.
- `packages/contracts/src/full-test-band.ts`: `fullTestOverallBand(task1, task2)`.
- `GradingModule` đã provide + export `FullTestSessionService`.
- Test runner: `node --import tsx --test` (API `src/grading/*.test.ts` đã nằm trong script `test`; contracts `test/*.test.ts`).

## Files to Create / Modify

- Create: `packages/contracts/src/full-test-session-contracts.ts`
- Modify: `packages/contracts/src/index.ts` — export file mới.
- Create: `packages/contracts/test/full-test-session-contracts.test.ts`
- Modify: `apps/api/src/grading/full-test-session.service.ts` — thêm outcome vào create, thêm `listOwned`.
- Modify: `apps/api/src/grading/grading.controller.ts` — truyền outcome khi persist.
- Create: `apps/api/src/grading/full-test-session-read-model.ts` — dựng detail + list item.
- Create: `apps/api/src/grading/full-test-sessions.controller.ts`
- Modify: `apps/api/src/grading/grading.module.ts` — đăng ký controller.
- Create: `apps/api/src/grading/full-test-session-read-model.test.ts`, `apps/api/src/grading/full-test-sessions.controller.test.ts`

## Contract shape (contracts)

```ts
export const fullTestTaskOutcomeSchema = z.enum(['graded', 'no_response', 'failed', 'unknown'])

// Một slot task trong session đã lưu
export const fullTestSessionTaskSlotSchema = z.discriminatedUnion('outcome', [
  z.object({ outcome: z.literal('graded'), submission: submissionDetailSchema }),
  z.object({ outcome: z.literal('no_response') }),
  z.object({ outcome: z.literal('failed') }),
  z.object({ outcome: z.literal('unknown') }), // session cũ thiếu outcome hoặc submission không còn
])

export const fullTestSessionDetailSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  task1: fullTestSessionTaskSlotSchema,
  task2: fullTestSessionTaskSlotSchema,
  overallBand: z.number().nullable(),
})

export const fullTestSessionListItemSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  overallBand: z.number().nullable(),
  task1: z.object({ outcome: fullTestTaskOutcomeSchema, submissionId: z.string().nullable(), band: z.number().nullable() }),
  task2: /* same */,
})

/** graded → band của bài; no_response → 0; failed/unknown → null. Overall chỉ khi cả 2 có band. */
export function fullTestSessionOverallBand(task1Band: number | null, task2Band: number | null): number | null
```

`fullTestSessionOverallBand` gọi `fullTestOverallBand`, không tự tính lại.

## Tasks & Steps

- [ ] Contracts: viết schema + types + helper ở trên; export từ `index.ts`; test helper (cả 2 band, thiếu 1, no_response = 0) và parse schema.
- [ ] Service: `CreateFullTestSessionInput` thêm `task1Outcome`/`task2Outcome` (`'graded' | 'no_response' | 'failed'`), ghi vào doc. `FullTestSession` thêm 2 field optional (doc cũ không có).
- [ ] Service: `listOwned(userId, page, limit)` → `{ items, total }`, filter `{userId}`, sort `createdAt: -1`, skip/limit (dùng index sẵn có).
- [ ] Controller grading: trong `persistFullTestSession` suy outcome: kết quả có `status: 'no_response'` → `no_response`; có kết quả thường → `graded`; `task2Result === null` (partial) → `failed`.
- [ ] Read model `buildFullTestSessionDetail(db, session)`: mỗi slot — có submissionId → `getSubmissionForUser` (catch `NotFoundException` → `unknown`); không có submissionId → dùng outcome đã lưu, thiếu → `unknown`. Band của slot graded = `submission.gradingResult?.overallBand ?? null`.
- [ ] Read model `buildFullTestSessionListItems(db, userId, sessions)`: gom mọi submissionId, 1 query `grading_results` (`essayId: {$in: ObjectIds}`) lấy `overallBand`; không N+1.
- [ ] Controller `@Controller('full-test-sessions')` + `@UseGuards(AuthGuard)`:
  - `GET /` với `page`/`limit` (clamp giống `SubmissionsController`: page ≥ 1, limit 1–50, mặc định 10) → `PaginatedResponse<FullTestSessionListItem>`.
  - `GET /:id` → `findOwned(userId, id)`; `null` → `NotFoundException('Full test session not found')`; sau đó build detail.
<!-- Updated: Validation Session 1 - gắn bài chấm lại Task 2 vào session -->
- [ ] `PATCH /full-test-sessions/:id/task2` body `{ submissionId }` (schema `attachFullTestTask2RequestSchema` trong contracts):
  - `findOwned` → không có → 404.
  - Chỉ cho phép khi `task2SubmissionId === null` và `task2Outcome` là `failed` hoặc thiếu (doc cũ); `no_response` hoặc đã có bài → 409.
  - `getSubmissionForUser(db, userId, submissionId)` (bài phải của chính user, ném 404 nếu không) và `essay.task === 'task2'`, không thì 400.
  - Service `attachTask2(userId, sessionId, submissionId)`: `updateOne({_id, userId, task2SubmissionId: null}, {$set: {task2SubmissionId, task2Outcome: 'graded'}})`; `matchedCount === 0` → 409 (chống race). Trả detail đã build.
  - Không gửi lại email (email Full Test đã gửi lúc partial; non-goal).
- [ ] Đăng ký controller trong `grading.module.ts`.
- [ ] Tests:
  - session của user khác / id không hợp lệ → 404 (không leak).
  - overall band == `fullTestOverallBand(t1, t2)` khi cả 2 graded; no_response + graded → dùng 0; failed → `null`; doc cũ không outcome + submissionId null → `unknown`, overall `null`.
  - list: chỉ trả session của user, đúng thứ tự, đúng `total/totalPages`.
  - `persistFullTestSession` ghi đúng outcome cho completed / partial / no_response.

## Verification

- `pnpm --filter @writebuddy/contracts test`
- `pnpm --filter @writebuddy/api test:grading`
- `pnpm run typecheck`

## Risks

- Doc cũ: chấp nhận `unknown`, không backfill (non-goal). Không có migration → không cần backup DB.
- `getSubmissionForUser` load cả rewrite cache — detail nặng hơn list; chỉ gọi ở `GET /:id` (2 submission), chấp nhận.
