---
phase: 1
title: "Contracts and API status write path"
status: pending
priority: P1
effort: 2h
dependencies: []
---

# Phase 1: Contracts and API status write path

## Overview

Thêm `status: 'pending' | 'processed'` (+ `processedAt`) vào shared contracts và Mongo `feedback` doc, filter theo status cho `GET /admin/feedback`, và endpoint `PATCH /admin/feedback/:id/status` trên `AdminController`. Không migration — legacy doc đọc thành `pending`.

## Requirements

- Functional:
  - `AdminFeedbackItem` có `status` (bắt buộc — service luôn map) và `processedAt: string | null`.
  - `GET /admin/feedback?page&limit&status?` — `status` optional enum; filter áp cho cả find lẫn count.
  - `PATCH /admin/feedback/:id/status` body `{status}` — 400 khi body sai, 404 khi id invalid/missing, trả về item đã cập nhật.
  - `POST /feedback` (create) insert `status: 'pending'` tường minh.
  - Revert processed → pending set `processedAt: null`.
- Non-functional: AdminGuard duy nhất sở hữu write path; response shape list và setStatus đồng nhất (mapper chung); không index/migration mới.

## Architecture

```
adminFeedbackListQuerySchema  += status?: 'pending' | 'processed'
adminFeedbackItemSchema       += status: feedbackStatusSchema, processedAt: string|null
adminFeedbackSetStatusSchema  = { status: feedbackStatusSchema }   (mới)

FeedbackService
  buildFeedbackFilter(status?): pending → $or[{status:'pending'},{status:{$exists:false}},{status:null}]
                                | processed → {status:'processed'}
                                | undefined → {}
  toAdminItem(row): status ?? 'pending' | processedAt ?? null | createdAt toISOString
  listForAdmin(page, limit, status?): Promise.all([countDocuments(filter), find(filter)...])
  setStatusForAdmin(id, status): ObjectId.isValid? → 404 : new ObjectId(id) → findOneAndUpdate({_id: objectId}, $set) → miss 404 → toAdminItem

AdminController (AuthGuard + AdminGuard, class-level)
  @Patch('feedback/:id/status') → safeParse body → 400 issues | service.setStatusForAdmin
```

Không có route `:id` GET/PATCH khác trên controller này nên không cần sắp thứ tự literal-vs-param.

## Related Code Files

- Modify: `packages/contracts/src/feedback-contracts.ts`
- Modify: `packages/contracts/test/feedback-contracts.test.ts`
- Modify: `apps/api/src/feedback/feedback.service.ts`
- Modify: `apps/api/src/feedback/feedback.service.test.ts`
- Modify: `apps/api/src/admin/admin.controller.ts`
- Create: `apps/api/src/admin/admin.controller.guard-wiring.test.ts`
- Delete: none

## Implementation Steps

1. Contracts (`feedback-contracts.ts`):
   - `export const feedbackStatusSchema = z.enum(['pending', 'processed'])` + `export type FeedbackStatus`.
   - `adminFeedbackListQuerySchema` thêm `status: feedbackStatusSchema.optional()`.
   - `adminFeedbackItemSchema` thêm `status: feedbackStatusSchema`, `processedAt: z.string().min(1).nullable()`.
   - `export const adminFeedbackSetStatusSchema = z.object({ status: feedbackStatusSchema })` + type.
2. Service (`feedback.service.ts`):
  - `FeedbackDocument` thêm `status?: FeedbackStatus` (OPTIONAL — legacy doc thiếu field; `processedAt?: Date | null`). Response schema vẫn bắt buộc `status` vì service luôn map qua `toAdminItem`.
   - `create()`: doc thêm `status: 'pending'` (không set `processedAt`).
   - Extract `toAdminItem(row: WithId<FeedbackDocument>)` dùng cho list + setStatus (giữ mapping `id`/`createdAt` hiện tại, thêm `status: row.status ?? 'pending'`, `processedAt: row.processedAt instanceof Date ? row.processedAt.toISOString() : null`).
  - Extract `buildFeedbackFilter(status?: FeedbackStatus)` — one shared object cho find + count. Pending branch `$or: [{status:'pending'},{status:{$exists:false}},{status:null}]` (doc `status: null` đọc thành pending, khớp mapper).
   - `listForAdmin(page, limit, status?)` dùng filter cho cả hai; giữ sort `{createdAt: -1}`.
  - `setStatusForAdmin(id: string, status: FeedbackStatus): Promise<AdminFeedbackItem>`:
    - `if (!ObjectId.isValid(id)) throw new NotFoundException(...)` (copy message pattern `admin-writing-questions.service.ts`).
    - `const objectId = new ObjectId(id)` — BẮT BUỘC convert tường minh; driver MongoDB không tự cast string → ObjectId trong filter, `{_id: id}` string sẽ no-match mọi lần (pattern thật: `admin-writing-questions.service.ts:530-533,542`).
    - `findOneAndUpdate({ _id: objectId }, { $set: { status, processedAt: status === 'processed' ? new Date() : null } }, { returnDocument: 'after' })`.
    - null result → `NotFoundException`. Map qua `toAdminItem`.
3. Controller (`admin.controller.ts`): import `Patch`, `adminFeedbackSetStatusSchema`; thêm PATCH mới VÀ forward status cho GET hiện có — `listFeedback` đổi call thành `this.feedbackService.listForAdmin(parsed.data.page, parsed.data.limit, parsed.data.status)` (hiện tại `:51` chỉ truyền page/limit; schema nhận status nhưng bị bỏ → filter chết không lỗi):
   ```ts
   @Patch('feedback/:id/status')
   async setFeedbackStatus(@Param('id') id: string, @Body() body: unknown): Promise<AdminFeedbackItem> {
     const parsed = adminFeedbackSetStatusSchema.safeParse(body);
     if (!parsed.success) throw new BadRequestException({ message: 'Invalid request', issues: parsed.error.flatten() });
     return this.feedbackService.setStatusForAdmin(id, parsed.data.status);
   }
   ```
4. Contract tests (`feedback-contracts.test.ts`): cập nhật mọi fixture `adminFeedbackItemSchema` hiện có (thiếu `status` sẽ fail — có chủ đích) + thêm `status`/`processedAt`; case item thiếu `status` → parse fail; case `adminFeedbackSetStatusSchema` nhận đúng 2 enum + reject string rác; case query `status=all` → fail, `status` omit → pass.
5. Service tests (`feedback.service.test.ts`) — fake-db phải capture filter truyền vào CẢ `find` lẫn `countDocuments` (harness hiện bỏ qua):
   - create inserts `status: 'pending'`.
   - list không truyền status → filter `{}` cho cả hai.
   - list `status='pending'` → `$or` filter (gồm branch `{status:null}`) cho cả hai; legacy row (không field status) map `status: 'pending'`, `processedAt: null`; row `status: null` cũng map `pending` và nằm trong kết quả pending.
   - list `status='processed'` → `{status:'processed'}`; row `status: null` KHÔNG nằm trong processed.
   - `setStatusForAdmin`: id rác → NotFoundException; findOneAndUpdate trả null → NotFoundException; **filter argument có `_id instanceof ObjectId`** (assert tường minh — bắt bug string-filter); set processed → `$set` có `processedAt: Date`; revert → `$set.processedAt === null`; response shape khớp `toAdminItem`.
6. Guard-wiring test — tạo `apps/api/src/admin/admin.controller.guard-wiring.test.ts`, copy đúng pattern `admin-writing-questions.controller.guard-wiring.test.ts` (Reflect metadata `GUARDS_METADATA`/`METHOD_METADATA`/`PATH_METADATA`):
   - class-level guards của `AdminController` deepEqual `[AuthGuard, AdminGuard]`.
   - KHÔNG handler nào của `AdminController` tự override guards (kể cả `setFeedbackStatus`).
   - `setFeedbackStatus` là `PATCH` tại path `feedback/:id/status`.
   - `FeedbackController` không có handler PATCH nào (user thường không có route set status).
7. Verify: `pnpm --filter @writebuddy/contracts build && pnpm --filter @writebuddy/contracts test`, `node --import tsx --test src/feedback/*.test.ts src/admin/admin.controller.guard-wiring.test.ts` (trong `apps/api`), rồi `pnpm run typecheck`.

- [x] Contract test mới + fixture cập nhật xanh; item thiếu `status` fail parse.
- [x] Service test xanh: filter chia sẻ find/count, `$or` legacy + null, 404 bad/missing id, `_id instanceof ObjectId`, processedAt set/clear.
- [x] Guard-wiring test xanh: class guards `[AuthGuard, AdminGuard]`, không handler override, `setFeedbackStatus` = PATCH `feedback/:id/status`, `FeedbackController` không PATCH.
- [x] `listFeedback` forward `parsed.data.status` vào `listForAdmin` (filter sống end-to-end qua HTTP; phase-2 smoke xác nhận).
- [x] `pnpm run typecheck` workspace xanh.

## Risk Assessment
- **Harness test cũ chỉ bắt sort/skip/limit** — test mới nếu quên capture filter ở `countDocuments` sẽ green giả khi implementation quên áp filter cho count. Mitigate: assertion phải đòi filter argument của cả hai calls.
- **Deploy lệch phase (web trước API)** — hai hệ quả: (a) item thiếu `status` → client zod không chạy ở client nên `undefined` trên UI — mọi nơi đọc status phải qua helper normalize `?? 'pending'`; (b) web mới GỬI `?status=` lên API cũ — `adminFeedbackListQuerySchema` là plain z.object, zod v4 strip unknown key lặng lẽ → controller 200 với dữ liệu KHÔNG filter, admin thấy sai mà không có error. Mitigate: deploy API trước/cùng lúc phase 2; không nới contract.
- **Accepted risk — toggle là last-write-wins** (đã chốt, không thêm CAS): `$set` vô điều kiện, hai admin (hoặc hai tab) đua trên cùng item → status bị lật ngầm + `processedAt` regenerate. Phù hợp pattern toggle hiện có của repo (`admin-writing-questions.service.ts:529-537` cũng unconditional); hệ quả tự phục hồi bằng toggle lại; HOLD scope cấm thêm hành vi mới.
- **Assumption có thể vỡ**: collection feedback lớn lên (vài nghìn doc) → filter + sort không index chậm. Tín hiệu: query list chậm thấy rõ. Response: thêm index `{status:1, createdAt:-1}` lúc đó — không phải bây giờ.
