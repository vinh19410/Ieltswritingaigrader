---
phase: 1
title: "Contracts: expose task-scoped type constants + siết admin schema"
status: pending
priority: P1
effort: "45m"
dependencies: []
---

# Phase 1: Contracts

## Overview

Export `TASK1_ESSAY_TYPES` / `TASK2_ESSAY_TYPES` full-list từ `packages/contracts` (dùng cho admin form). Siết `type` trong `adminWritingQuestionCreateSchema` và `adminWritingQuestionUpdateSchema` về `essayTypeSchema`. Trước đó verify DB dev (+ prod readonly nếu có) không có record `type` ngoài enum. Không refactor `custom-question-setup.tsx` — user-facing giữ list curated local.

## Requirements

- Functional:
  - `packages/contracts` export hai hằng số typed `readonly EssayType[]`: `TASK1_ESSAY_TYPES` và `TASK2_ESSAY_TYPES`.
  - Hai list chứa **toàn bộ** giá trị của `essayTypeSchema` (18 giá trị), phân theo task:
    - Task 1 (chart/visual): `bar chart`, `line graph`, `pie chart`, `table`, `map`, `process`, `mixed`, `unknown`.
    - Task 2 (essay): `opinion`, `agree or disagree`, `discussion`, `causes, problems and solutions`, `advantages and disadvantages`, `advantages`, `two-part question`, `positive or negative development`, `problem-solution`, `report`.
  - Compile-time check: union `(typeof TASK1_ESSAY_TYPES)[number] | (typeof TASK2_ESSAY_TYPES)[number]` phải khớp `EssayType` (không thừa, không thiếu).
  - `adminWritingQuestionCreateSchema.type` = `essayTypeSchema`.
  - `adminWritingQuestionUpdateSchema.type` = `essayTypeSchema.optional()`.
  - Giữ nguyên `adminWritingQuestionResponseSchema.type: z.string()` (không siết response để tương thích legacy nếu có).
  - Giữ nguyên `adminWritingQuestionsListQuerySchema.type: z.string().trim().min(1).optional()` (filter list không cần enum).
- Non-functional:
  - Không rename `EssayType` / `essayTypeSchema`.
  - Không breaking change với các consumer đã dùng `EssayType` (grading, submission, revision-flow, ...).

## Architecture

Add tới `packages/contracts/src/grading-contracts.ts` ngay sau khai báo `essayTypeSchema`:

```ts
export const TASK1_ESSAY_TYPES = [
  'bar chart', 'line graph', 'pie chart', 'table', 'map', 'process', 'mixed', 'unknown',
] as const satisfies readonly EssayType[]

export const TASK2_ESSAY_TYPES = [
  'opinion', 'agree or disagree', 'discussion', 'causes, problems and solutions',
  'advantages and disadvantages', 'advantages', 'two-part question',
  'positive or negative development', 'problem-solution', 'report',
] as const satisfies readonly EssayType[]

// Compile-time completeness guard: fails to build if a new EssayType is added
// but not routed into one of the two lists.
type _AllEssayTypesRouted = Exclude<
  EssayType,
  (typeof TASK1_ESSAY_TYPES)[number] | (typeof TASK2_ESSAY_TYPES)[number]
> extends never
  ? true
  : never
const _essayTypesRouted: _AllEssayTypesRouted = true
void _essayTypesRouted
```

Tại `admin-writing-questions-contracts.ts`: import `essayTypeSchema` và thay chỗ `type: z.string().trim().min(1)` bằng `essayTypeSchema` (create) / `essayTypeSchema.optional()` (update).

## Related Code Files

- Modify: `packages/contracts/src/grading-contracts.ts` — thêm `TASK1_ESSAY_TYPES`, `TASK2_ESSAY_TYPES`, completeness guard.
- Modify: `packages/contracts/src/admin-writing-questions-contracts.ts` — import + siết create/update.
- Read (context, không sửa): `apps/web/src/app/components/custom-question-setup.tsx:18-27` — giữ list curated local; admin dùng full-list contracts.

## Implementation Steps

1. **DB safety check (trước khi code)** — kết nối MongoDB **dev VÀ prod (readonly)**, chạy trên từng cluster:
   ```js
   db.getCollection('writing-questions').aggregate([
     { $group: { _id: '$type', count: { $sum: 1 } } },
     { $sort: { count: -1 } }
   ])
   ```
   Prod là nguồn drift thực tế nhất vì crawler đã chạy trên prod. So sánh output với 18 giá trị `essayTypeSchema`. Nếu bất kỳ cluster nào có `type` ngoài enum → **STOP**, báo user, quyết định (mở rộng enum vs migrate) trước khi tiếp tục. Nếu prod readonly access không có → chấp nhận ship + monitor 400 trên admin update endpoint 24h.
2. Sửa `packages/contracts/src/grading-contracts.ts`: thêm 2 constants + completeness guard.
3. Sửa `packages/contracts/src/admin-writing-questions-contracts.ts`: import `essayTypeSchema`, thay `type` trong create/update.
4. `pnpm --filter @writebuddy/contracts build` — verify TS compile.
5. `pnpm run typecheck` — verify không consumer nào bị lệ thuộc kiểu bể (đặc biệt `AdminWritingQuestionCreate.type`, `AdminWritingQuestionUpdate.type`).
6. Chạy test API admin questions (nếu có): `pnpm --filter @writebuddy/api test -- admin-writing-questions`.

## Success Criteria

- [ ] DB **dev + prod (readonly)** không có `type` ngoài `essayTypeSchema` (hoặc đã mở rộng enum để phủ); nếu không access prod được → ghi vào rollout notes để monitor 400 sau merge.
- [ ] `TASK1_ESSAY_TYPES` + `TASK2_ESSAY_TYPES` export từ `@writebuddy/contracts`.
- [ ] Completeness guard build pass (thêm giá trị mới vào `essayTypeSchema` mà không route → TS lỗi).
- [ ] `adminWritingQuestionCreateSchema.parse({ type: 'not-a-type', ... })` throw ZodError.
- [ ] `pnpm run typecheck` + `pnpm run check` pass.
- [ ] Manual: POST `/admin/writing-questions` với `type: "invalid"` → 400.

## Risk Assessment

- **Risk:** Consumer khác (crawler, importer, grading) truyền `type` không nằm trong enum vào admin schema. **Mitigation:** admin schema chỉ dùng ở admin controller (importer path dùng schema riêng, ghi collection trực tiếp). Verify bằng grep `adminWritingQuestionCreateSchema` / `adminWritingQuestionUpdateSchema`. **Signal:** typecheck fail. **Response:** giữ importer path riêng, không đụng.
- **Risk:** Update payload legacy client gửi lên `type: "opinion"` với casing khác. **Mitigation:** enum literal check-sensitive; verify không có normalization layer cũ. Chỉ admin console gọi, và admin console sau Phase 2 dùng dropdown → không có casing lệch.
