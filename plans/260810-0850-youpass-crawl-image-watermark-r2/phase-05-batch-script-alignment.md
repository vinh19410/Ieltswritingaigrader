---
phase: 5
title: "Batch script alignment (asset ID key + shared pipeline)"
status: pending
priority: P2
effort: 30m
dependencies: [1]
---

# Phase 5: Batch script alignment (asset ID key + shared pipeline)

## Overview
Đồng bộ `remove-youpass-watermarks-batch.ts` với convention crawler: R2 key = `writing-questions/{assetId}.png` (parse từ YouPass URL) thay vì `{Mongo _id}`. Refactor để tái sử dụng `image-watermark-pipeline` module (phase 1).

## Requirements
- Functional:
  - Batch script parse assetId từ `imageUrl` document; nếu không parse được (URL đã không phải YouPass) → skip.
  - Dùng cùng `processYoupassImage` module → cùng thuật toán, cùng key format.
  - Update `imageUrl` và `sourceImageUrl` trên document (khớp schema mới từ phase 2).
- Non-functional:
  - Idempotent: chạy lại lần 2 → HEAD hit → chỉ update Mongo document, không re-upload.
  - Concurrency giữ 10 (script env cho phép cao hơn crawler live).

## Related Code Files
- Modify:
  - [remove-youpass-watermarks-batch.ts](apps/api/src/scripts/remove-youpass-watermarks-batch.ts)

## Implementation Steps
1. Import `parseYoupassAssetId` + `createImagePipeline` từ writing-question-crawler module.
2. Bỏ hàm `removeWatermark` local + S3 client local → dùng pipeline.
3. `processOne`:
   ```ts
   const result = await pipeline.processYoupassImage(doc.imageUrl)
   if (!result) return 'error'
   await db.collection('writing_questions').updateOne(
     { _id: new ObjectId(id) },
     { $set: { imageUrl: result.r2Url, sourceImageUrl: doc.imageUrl, updatedAt: new Date() } },
   )
   ```
4. Query filter giữ `{ imageUrl: { $regex: 'youpass' } }` — chỉ target rows còn cần backfill.

## Success Criteria
- [ ] Chạy `pnpm --filter @writebuddy/api script remove-youpass-watermarks-batch` (dry run trên dev DB) → update thành công, không tạo object rác R2.
- [ ] Rerun script lần 2 → HEAD hit → 0 upload, chỉ Mongo update (nếu doc chưa có `sourceImageUrl`).
- [ ] Object R2 key có format `writing-questions/{uuid}.png` không phải `{ObjectId}`.

## Risk Assessment
- **Risk**: Existing R2 objects (nếu batch đã chạy prod với `_id` key) trở thành orphan. → Chấp nhận (chi phí lưu trữ nhỏ) hoặc viết `cleanup-r2-orphan-object.ts` sau này. Không blocker.
- **Risk**: Doc có `imageUrl` không phải YouPass URL nhưng lọt qua regex `youpass` (unlikely). → Parse fail sẽ skip.
- **Assumption**: Script chỉ chạy manual bởi maintainer (không cron). Signal: grep cron config; nếu có auto-run, review lại.
