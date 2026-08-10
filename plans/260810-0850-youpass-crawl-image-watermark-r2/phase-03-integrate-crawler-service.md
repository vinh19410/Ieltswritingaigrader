---
phase: 3
title: "Integrate image pipeline into CrawlWritingQuestionsService"
status: pending
priority: P1
effort: 1.5h
dependencies: [1, 2]
---

# Phase 3: Integrate image pipeline into CrawlWritingQuestionsService

## Overview
Chèn bước xử lý ảnh vào `runCrawl()` giữa `crawlYoupass()` và `runWritingQuestionImportRecords()`. Áp dụng per-record fallback + systemic guard. Mở rộng `crawl_runs` summary với image metrics.

## Requirements
- Functional:
  - Sau khi crawl 2 tasks xong (records = task1+task2), lặp records với `imageUrl` khớp `cms.youpass.vn`:
    - Gọi `processYoupassImage(record.imageUrl)`.
    - Nếu return `{r2Url, assetId}`: set `record.sourceImageUrl = record.imageUrl; record.imageUrl = r2Url`.
    - Nếu return null: giữ nguyên record (fallback YouPass URL), tăng `imageFailures`.
    - Tăng `imagesAttempted`; nếu HEAD hit → `imageSkippedExisting++`; nếu process mới → `imageProcessed++`.
  - Records có `imageUrl` không phải YouPass → không đụng.
  - Concurrency 3 (Promise pool, tương tự batch script `runBatch`).
  - Systemic guard: nếu `imageFailures / imagesAttempted > 0.3` **và** `imagesAttempted >= 5` → throw error trước upsert; error message ghi rõ ratio.
- Non-functional:
  - Image step nằm trong outer try/catch của `runCrawl` — fail → ghi `crawl_runs` status=failed như hiện tại.
  - Image step không được block quá lâu: soft budget 5 phút cho toàn batch (~40 ảnh × 8s avg).

## Architecture

```
runCrawl():
  ...
  const records = [...task1, ...task2]
  guardEmptyCrawl(records)
  const imageStats = await enrichWithR2Images(records, imagePipeline)
  guardImageFailureRate(imageStats)      // throw if > 30% and >= 5 attempts
  const result = await runWritingQuestionImportRecords({...})
  const summary = buildSummary({..., imageStats})
  ...
```

`enrichWithR2Images(records, pipeline)` là helper mới:
- Filter records có YouPass URL.
- Promise pool (concurrency 3).
- Mutate record in place: set `sourceImageUrl`, replace `imageUrl`.
- Return `{ imagesAttempted, imageProcessed, imageFailures, imageSkippedExisting }`.

## Related Code Files
- Modify:
  - [crawl-writing-questions.service.ts](apps/api/src/writing-question-crawler/crawl-writing-questions.service.ts) — inject `ImagePipeline` qua constructor, gọi `enrichWithR2Images`, thêm systemic guard.
  - [crawl-run-summary.ts](apps/api/src/writing-question-crawler/crawl-run-summary.ts) — extend `CrawlRunSummary` với `imageStats` field.
  - `apps/api/src/writing-question-crawler/writing-question-crawler.module.ts` (nếu tồn tại) — provide `ImagePipeline` factory từ ConfigService.
- Create:
  - `apps/api/src/writing-question-crawler/enrich-with-r2-images.ts`
  - `apps/api/src/writing-question-crawler/enrich-with-r2-images.test.ts`
  - `apps/api/src/writing-question-crawler/guard-image-failure-rate.ts` (tiny) + test.

## Implementation Steps
1. Extend `CrawlRunSummary` type + `buildSummary()` argument với `imageStats?: {attempted, processed, failures, skippedExisting}`.
2. Viết `enrich-with-r2-images.ts`:
   ```ts
   export async function enrichWithR2Images(
     records: ImporterRecord[],
     pipeline: ImagePipeline,
     concurrency = 3,
   ): Promise<ImageStats>
   ```
   - Filter records theo host `cms.youpass.vn`.
   - Chạy pool, mutate `record.sourceImageUrl` + `record.imageUrl`.
   - Track stats (bao gồm `skippedExisting` từ pipeline signal — cần pipeline trả `{r2Url, assetId, cached: boolean}`).
3. Viết `guard-image-failure-rate.ts` — pure function throw Error khi vượt ngưỡng.
4. Sửa `crawl-writing-questions.service.ts`:
   - Constructor: inject `ImagePipeline` (provide qua module với factory dùng ConfigService để đọc env R2_*).
   - Trong `runCrawl` (giữa `guardEmptyCrawl` và `runWritingQuestionImportRecords`): gọi `enrichWithR2Images` + `guardImageFailureRate`.
   - Truyền `imageStats` vào `buildSummary`.
5. Update tests:
   - `crawl-writing-questions.service.test.ts` (nếu có): mock pipeline; assert `imageUrl` được rewrite; assert guard throws khi failure rate cao.
   - Nếu chưa có, viết integration-style test dùng in-memory mongo hoặc mock repository.

## Success Criteria
- [ ] Sau enrich, tất cả records có YouPass URL → được thay bằng R2 URL (verify với test).
- [ ] `record.sourceImageUrl` được set đúng bằng YouPass URL cũ.
- [ ] Systemic guard throw khi 40% mock fail; guardImageFailureRate được test.
- [ ] `crawl_runs` document lưu được `imageStats` (verify với integration test hoặc snapshot buildSummary).
- [ ] Concurrency pool tôn trọng limit 3 (test bằng đếm inflight max).

## Risk Assessment
- **Risk**: soft budget 5 phút không có timeout cứng → nếu magick treo, cron sẽ hold longer. → `execFile` đã có timeout 10s (phase 1), và per-record thất bại đếm vào failures.
- **Risk**: ConfigService không có R2_* env (dev local) → factory phải throw sớm với message rõ. → Fail-fast trong module provider khi tạo pipeline nếu env thiếu.
- **Risk**: Existing `runCrawl` test cứng snapshot summary không có `imageStats`. → Update expectation, đảm bảo optional.
- **Assumption**: `runWritingQuestionImportRecords` không đọc `imageUrl` để làm gì khác ngoài normalize vào doc + hash (đã xử lý ở phase 2). Signal: `rg imageUrl apps/api/src/writing-question-importer/`. Response: nếu có consumer khác, đánh giá riêng.
