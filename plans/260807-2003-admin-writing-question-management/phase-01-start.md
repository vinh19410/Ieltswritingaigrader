---
title: "Phase 1: Fix importer status reset (P0)"
status: todo
priority: P1
---

# Phase 1: Fix importer status reset (P0)

## Overview

Điều kiện tiên quyết cho toàn bộ tính năng publish. Importer hiện `$set` cả `status` khi re-import → chạy lại import sẽ đưa mọi câu admin đã `published` về `draft` (unpublish toàn bộ). Fix: chuyển `status` vào `$setOnInsert` để chỉ set khi insert mới, giữ nguyên status của câu đã tồn tại. Phase này độc lập, có thể ship trước các phase khác.

## Bug đã verify (evidence)

`apps/api/src/writing-question-importer/writing-question-repository.ts:63-84`:

```ts
const document = buildWritingQuestionDocument(record, now)
const { createdAt, contentHash, ...setFields } = document // setFields VẪN chứa status:'draft'
return {
  updateOne: {
    filter: { contentHash },
    update: {
      $set: setFields,                       // <-- $set đè status khi re-import
      $setOnInsert: { contentHash, createdAt },
      // ...
```

`buildWritingQuestionDocument` (build-writing-question-document.ts:18,41) luôn set `status: 'draft'`. Vì `status` nằm trong `setFields`, re-import matched doc sẽ ghi đè `status` published → `draft`.

## Requirements

- [ ] Re-import một câu đang `published` KHÔNG đổi status của nó.
- [ ] Insert câu mới vẫn nhận `status: 'draft'` (hành vi cũ giữ nguyên).
- [ ] Các field nội dung khác (title, prompt, tags, imageUrl, updatedAt, importedAt...) vẫn được `$set` cập nhật trên re-import như cũ.

## Related Code Files

- Modify: `apps/api/src/writing-question-importer/writing-question-repository.ts` — loại `status` khỏi `$set`, thêm vào `$setOnInsert`.
- Modify (test): `apps/api/src/writing-question-importer/writing-question-repository.integration.test.ts` (nếu tồn tại; nếu không, thêm case vào test importer hiện có) — thêm case "re-import giữ published status".

## Implementation Steps

1. Trong `upsertWritingQuestions`, tách `status` ra khỏi `setFields`:
   ```ts
   const { createdAt, contentHash, status, ...setFields } = document
   // ...
   $set: setFields,
   $setOnInsert: { contentHash, createdAt, status }, // status chỉ set khi insert
   ```
2. Kiểm tra `mapBulkWriteResult` không phụ thuộc vị trí field (không đổi).
3. Thêm/mở rộng integration test: seed 1 doc `published` cùng `contentHash` với record import → sau `upsertWritingQuestions` assert doc vẫn `published` và các field nội dung được cập nhật.
4. Xác nhận test insert-mới vẫn `status:'draft'`.

## Todo

- [ ] Sửa `writing-question-repository.ts` ($setOnInsert status)
- [ ] Thêm integration test "re-import preserves published status"
- [ ] Chạy `pnpm --filter @writebuddy/api test:writing-questions-importer` xanh

## Success Criteria

- [ ] Test mới đỏ trước fix, xanh sau fix (chứng minh bug).
- [ ] `pnpm --filter @writebuddy/api test:writing-questions-importer` xanh toàn bộ.

## Risk Assessment

- **Risk:** doc `draft` cũ do importer tạo trước đây sẽ không bao giờ tự thành published qua re-import (đúng như ý đồ — publish là hành vi admin chủ động). Không phải regression.
- **Risk thấp:** nếu ai đó dựa vào re-import để reset status về draft (workflow ngầm) — không có bằng chứng workflow này tồn tại; importer là draft-only CLI. Signal nếu sai: importer test khác gãy. Response: xem lại kỳ vọng test, không revert fix.
