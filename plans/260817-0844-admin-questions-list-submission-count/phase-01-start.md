---
phase: 1
title: "Contract, index, and list API"
status: pending
priority: P1
effort: "2h"
dependencies: []
---

# Phase 1: Contract, index, and list API

## Overview

Thêm `submissionCount` vào list contract và hydrate count trong `AdminWritingQuestionsService.list` bằng aggregate page-scoped trên `essays.questionId` (string hex).

## Context Links

- Kongming: `reports/kongming-advice.md`
- Scout: `reports/scout-report.md`
- Contract hiện tại: `packages/contracts/src/admin-writing-questions-contracts.ts`
- List: `apps/api/src/admin/admin-writing-questions.service.ts` (`list` ~136–160, `toResponse` ~477)
- Submit write path: `apps/api/src/grading/grading.service.ts` ~76–86
- Index: `apps/api/src/database/ensure-indexes.service.ts` ~15–21
- Fake DB: `apps/api/src/admin/admin-writing-questions.service.test.ts` `createFakeDb.collection()` bỏ tên collection

## Requirements

- Functional: mỗi item list có `submissionCount >= 0` = số `essays` có `questionId` === `String(question._id)`.
- Functional: create/update/setStatus/archive/removeWatermark giữ `adminWritingQuestionResponseSchema` — không required count.
- Non-functional: 1 aggregate cho cả page (max 50 id). Không N+1. `$in` dùng string hex, không ObjectId.
- Non-functional: index sparse `{ questionId: 1 }` trên `essays`.

## Architecture

1. Giữ `find` + `countDocuments` `writing_questions` như hiện tại.
2. `ids = docs.map((d) => String(d._id))`. Page rỗng → skip aggregate.
3. `essays.aggregate([{ $match: { questionId: { $in: ids } } }, { $group: { _id: '$questionId', count: { $sum: 1 } } }])`.
4. Map item: `submissionCount: counts.get(id) ?? 0`.
5. `toResponse` write path không đổi.

## Related Code Files

- Modify: `packages/contracts/src/admin-writing-questions-contracts.ts`
- Modify: `packages/contracts/test/admin-writing-questions-type-contracts.test.ts`
- Modify: `apps/api/src/admin/admin-writing-questions.service.ts`
- Modify: `apps/api/src/admin/admin-writing-questions.service.test.ts`
- Modify: `apps/api/src/database/ensure-indexes.service.ts`

## Implementation Steps

1. `adminWritingQuestionListItemSchema = adminWritingQuestionResponseSchema.extend({ submissionCount: z.number().int().min(0) })`. Đổi `adminWritingQuestionsListResponseSchema.items` sang list item schema. Export type.
2. `EnsureIndexesService`: `essays.createIndex({ questionId: 1 }, { sparse: true, background: true })`.
3. `list()`: aggregate + map. Helper nhỏ `countSubmissionsByQuestionIds(ids: string[])` trong cùng file nếu `list` phình.
4. Fake DB: `collection(name)` tách `writing_questions` vs `essays`; implement `aggregate` `$match` `$in` string + `$group` `$sum`. Seed essays trong test list.
5. Tests:
   - 2 questions; 3 essays cùng id A (1 không có `grading_results`); id B không essay → counts 3 và 0.
   - Essay thiếu `questionId` không đếm.
   - Page rỗng không gọi aggregate (hoặc gọi với skip).
   - Contract: list item parse ok với count; response mutation không bắt count.

## Success Criteria

- [ ] List type/schema có `submissionCount`.
- [ ] Write-path schema không required count.
- [ ] Index khai báo trong `ensure-indexes.service.ts`.
- [ ] Unit tests list + contracts pass: `pnpm --filter @writebuddy/contracts test` và `pnpm --filter @writebuddy/api test -- admin-writing-questions.service.test.ts`.

## Risk Assessment

- `$in` nhầm ObjectId → cả cột 0. Mitigation: match string hex đúng write path (`questionId: questionId.toHexString()` / `toString()`).
- Fake DB không tách collection → test gãy hoặc đếm nhầm. Mitigation: bước 4 bắt buộc trước test mới.
- Quên index → COLLSCAN khi essays lớn. Signal: explain `$match questionId $in` không dùng index. Response: thêm index như bước 2.

## Security Considerations

Admin-only (`AdminGuard` sẵn). Count là số nguyên, không lộ PII/essay content.
