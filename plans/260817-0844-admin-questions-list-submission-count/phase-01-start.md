---
phase: 1
title: "Contract, index, and list API"
status: completed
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
- Functional (red-team A): write path chuẩn hóa `questionId` tại grade boundary — hex hợp lệ → lưu `new ObjectId(v).toHexString()` (lowercase canonical); hex không hợp lệ → bỏ field. Hiện tại `grading.service.ts:82` lưu raw client string.
- Non-functional: 1 aggregate cho cả page (max 50 id). Không N+1. `$in` dùng string hex, không ObjectId.
- Non-functional: index sparse `{ questionId: 1 }` trên `essays`. Index đơn trường này BẮT BUỘC: compound `{ userId: 1, questionId: 1, submittedAt: -1 }` sẵn có (ensure-indexes ~18-21) có prefix `userId` nên KHÔNG phục vụ được `$match { questionId }` — không được coi là redundant mà drop.

## Architecture

1. Giữ `find` + `countDocuments` `writing_questions` như hiện tại.
2. `ids = docs.map((d) => String(d._id))`. Page rỗng → skip aggregate hoàn toàn (không gọi).
3. `essays.aggregate([{ $match: { questionId: { $in: ids } } }, { $group: { _id: '$questionId', count: { $sum: 1 } } }])`.
4. Map item: `submissionCount: counts.get(id) ?? 0`.
5. `toResponse` write path không đổi.
6. Error path (red-team H): aggregate lỗi → PROPAGATE (không try/catch, fail loud như list hiện tại). Không bao giờ fallback 0 im lặng — admin sẽ tin số sai.

## Related Code Files

- Modify: `packages/contracts/src/admin-writing-questions-contracts.ts`
- Modify: `packages/contracts/test/admin-writing-questions-type-contracts.test.ts`
- Modify: `apps/api/src/admin/admin-writing-questions.service.ts`
- Modify: `apps/api/src/admin/admin-writing-questions.service.test.ts`
- Modify: `apps/api/src/database/ensure-indexes.service.ts`
- Modify: `apps/api/src/grading/grading.service.ts` (chuẩn hóa `questionId` tại insert, ~82)

## Implementation Steps

1. `adminWritingQuestionListItemSchema = adminWritingQuestionResponseSchema.extend({ submissionCount: z.number().int().min(0) })` (schema MỚI, chưa tồn tại — tạo rồi mới extend được). Đổi `adminWritingQuestionsListResponseSchema.items` sang list item schema. Export type.
2. `EnsureIndexesService`: `essays.createIndex({ questionId: 1 }, { sparse: true, background: true })`.
3. `grading.service.ts` insert (~82): normalize `questionId` — `ObjectId.isValid(v)` → lưu `new ObjectId(v).toHexString()`, else bỏ field. (Idempotent với web client đang gửi lowercase hex.)
4. `list()`: aggregate + map. Helper nhỏ `countSubmissionsByQuestionIds(ids: string[])` trong cùng file nếu `list` phình.
5. Fake DB: `collection(name)` tách `writing_questions` vs `essays` theo tên. `aggregate` implement `$match` `$in` bằng STRING EQUALITY (KHÔNG reuse `matches()` — matcher hiện chỉ ObjectId `$in` tại ~34-37) + `$group` `$sum`. Essay seeds trong test list dùng `questionId` STRING (`String(_id)`), không bao giờ ObjectId.
6. Tests:
   - 2 questions; 3 essays cùng id A; id B không essay → counts 3 và 0.
   - Essay thiếu `questionId` không đếm.
   - Page rỗng → KHÔNG gọi aggregate (assert gọi với skip / mảng rỗng bị từ chối).
   - Normalize: grade-boundary lưu uppercase hex → DB có lowercase canonical; hex không hợp lệ → field bị bỏ.
   - Equivalence (red-team G): 1 test seed essay với ĐÚNG doc shape `gradeEssay` build (sau normalize bước 3) rồi assert `list` count — chứng minh `String(question._id)` khớp stored value.
   - Contract: list item parse ok với count; response mutation không bắt count.

## Success Criteria

- [x] List type/schema có `submissionCount`.
- [x] Write-path schema không required count.
- [x] Index khai báo trong `ensure-indexes.service.ts` (+ rationale compound userId-prefix không dùng được).
- [x] `questionId` lưu canonical lowercase hex hoặc bị bỏ.
- [x] Unit tests list + contracts pass: `pnpm --filter @writebuddy/contracts test` và narrow: `pnpm --filter @writebuddy/api exec node --import tsx --test src/admin/admin-writing-questions.service.test.ts` (test script api là glob list cố định — KHÔNG dùng `test -- <file>`).

## Risk Assessment

- `$in` nhầm ObjectId → cả cột 0. Mitigation: aggregate so string hex; normalize tại write (bước 3) + test equivalence (bước 6).
- Non-web client gửi uppercase/padded hex: `ObjectId` tolerant readers (`grading-question-source-identity.ts:25-27`) phân giải được nhưng string `$in` không → normalize tại write là hàng rào thực duy nhất. Essay cũ (pre-normalize) vẫn có thể miss — chấp nhận (non-goal: no backfill).
- Fake DB không tách collection → test gãy hoặc đếm nhầm. Mitigation: bước 5 bắt buộc trước test mới; `$in` string equality, seeds string.
- Quên index → COLLSCAN khi essays lớn. Signal: explain `$match questionId $in` không dùng index. Response: thêm index như bước 2.
- Metric pollution (red-team L): user xác thực có thể POST grade lặp với `questionId` bất kỳ để inflate count — inherent theo locked decision (1 lượt = 1 essays doc), bounded bởi AuthGuard + TierAwareQuotaGuard. Ghi nhận, không fix trong scope này.

## Security Considerations

Admin-only (`AdminGuard` sẵn, verified `admin-writing-questions.controller.ts:52-53`). Count là số nguyên, không lộ PII/essay content. `$in` array server-derived từ page ids (limit ≤50), không user input. Count integrity bounded bởi auth+quota (xem Risk Assessment — metric pollution).
