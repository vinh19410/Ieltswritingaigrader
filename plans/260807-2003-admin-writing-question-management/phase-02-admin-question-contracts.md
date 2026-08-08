---
title: "Phase 2: Admin question contracts"
status: todo
priority: P1
---

# Phase 2: Admin question contracts

## Overview

Định nghĩa contracts (zod) riêng cho admin question management trong `packages/contracts`. Tách hoàn toàn khỏi `writing-question-contracts.ts` public để không lộ `status`/timestamps ra public API. Là nền cho Phase 3 (API) và Phase 4 (web dùng chung type + zodResolver).

## Related Code Files

- Create: `packages/contracts/src/admin-writing-questions-contracts.ts`
- Modify: `packages/contracts/src/index.ts` (hoặc barrel export tương ứng) — export schemas/types mới.
- Reference (pattern zod + pagination): `packages/contracts/src/admin-users-contracts.ts`; enum task/type lấy từ `writing-question-contracts.ts` (`TYPE_LABEL_MAP`).

## Requirements

- [ ] `writingQuestionStatusSchema = z.enum(['draft','published','archived'])` + type export.
- [ ] `adminWritingQuestionsListQuerySchema`: `task?` (`task1|task2`), `type?`, `status?` (enum trên, mặc định exclude `archived` — xem Phase 3), `search?` (string), `page`/`limit` (theo pattern `adminUsersListQuerySchema`).
- [ ] `adminWritingQuestionResponseSchema`: `id, task, type, title, prompt, imageUrl?, sourceUrl?, tags[], status, difficulty?, sampleAnswer?, sourceName?, createdAt, updatedAt` (admin thấy đủ; KHÔNG expose `rawPayload`, `contentHash`).
- [ ] `adminWritingQuestionsListResponseSchema`: `{ items: AdminWritingQuestionResponse[], total: number }` (hoặc dùng `PaginatedResponse<...>` sẵn có nếu shape khớp).
- [ ] `adminWritingQuestionCreateSchema` (body POST): `task` (required), `type` (required), `title` (required, non-empty), `prompt` (required, non-empty), `imageUrl?` (url), `sourceUrl?` (url), `tags?` (string[]), `difficulty?`, `sampleAnswer?`. KHÔNG nhận `status`/`contentHash` (create luôn `draft`, hash server tính).
- [ ] `adminWritingQuestionUpdateSchema` (body PATCH): partial của create fields; validate ít nhất 1 field.
- [ ] `adminWritingQuestionSetStatusSchema` (body): `{ status: 'draft'|'published'|'archived' }`.
- [ ] `adminWritingQuestionsBulkStatusSchema` (body bulk): `{ ids: string[] (min 1, max hợp lý vd 200), status: 'draft'|'published'|'archived' }`.

## Implementation Steps

1. Tạo file contracts mới, khai báo các zod schema + `z.infer` types như trên.
2. Chuẩn hóa `imageUrl`/`sourceUrl` là `z.string().url().optional()`; `title`/`prompt` `.trim().min(1)`.
3. `task` dùng chung enum `['task1','task2']`; `type` để `z.string()` (giữ mở như importer) — không hardcode danh sách type.
4. Export tất cả qua barrel index để `@writebuddy/api` và `apps/web` import được.
5. Không đụng `writingQuestionResponseSchema` public.

## Todo

- [ ] Tạo `admin-writing-questions-contracts.ts`
- [ ] Export qua index barrel
- [ ] `pnpm --filter @writebuddy/contracts build`/typecheck xanh

## Success Criteria

- [ ] `import { adminWritingQuestionCreateSchema, ... } from '@writebuddy/contracts'` compile ở cả api và web.
- [ ] Public `writingQuestionResponseSchema` không đổi (diff sạch).

## Risk Assessment

- **Risk:** trùng lặp enum status giữa contracts và importer zod (`writingQuestionStatusSchema` importer chỉ `draft`). Giữ 2 schema tách biệt: importer vẫn chỉ tạo `draft`; enum 3-giá-trị là của admin. Không hợp nhất để tránh cho importer vô tình tạo `published`.
