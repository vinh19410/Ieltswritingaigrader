---
title: "YouPass Crawl — Watermark Removal + R2 Storage"
description: "Tích hợp bước tải ảnh → xóa watermark → upload R2 vào scheduled YouPass crawl, giữ contentHash ổn định bằng cách hash trên source URL"
status: completed
priority: P2
effort: 6h
branch: claude/remove-youpass-watermark-73ece6
tags: [crawler, youpass, watermark, r2, cloudflare, imagemagick]
created: 2026-08-10
---

# YouPass Crawl — Watermark Removal + R2 Storage

## Red Team Corrections (kongming, 2026-08-10) — MUST APPLY DURING COOK

Full report: [reports/kongming-plan-review-260810-0907.md](reports/kongming-plan-review-260810-0907.md). Verdict: GO conditional. Address items below before or during implementation.

1. **Phase 1 — execFile spec**: async `execFile('magick', ['-',...], {input: buffer})` is invalid (`input` is `execFileSync`-only). Implement with promisified `execFile` on **temp files** (mirror batch script pattern), array args, `-fuzz 3% -fill "#FFFBFB" -opaque "#F5F1F1"`, bounded timeout, cleanup on any exit. Do NOT `spawn` + stdin/stdout binary pipes.
2. **Phase 1 — remove aws-sdk add-dep step**: `@aws-sdk/client-s3 ^3.1063.0` already in `apps/api/package.json:31`.
3. **Phase 3 — lazy R2 validation**: R2 vars are dev-optional. Do not throw at Nest bootstrap when env is missing. Provider returns a factory; `runCrawl` throws a clear error and records failure into `crawl_runs` when the image step is invoked without config. Keep API bootable in dev/CI.
4. **Phase 3 — guard formula fix**: threshold ratio must be `imageFailures / (imagesAttempted - imageSkippedExisting)` with `>= 5` real-process samples; HEAD hits do not dilute. Update phase 3 spec + phase 6 test accordingly.
5. **Phase 3 — extend contracts + record types**:
   - Update `ImporterRecord` (`apps/api/src/writing-question-crawler/crawl-youpass.ts`) with `sourceImageUrl?: string`.
   - Add optional `imageStats` to `crawlRunSummaryDtoSchema` (`packages/contracts/src/admin-crawl-contracts.ts`) so admin API/UI can surface stats. If out of scope, add a non-goal note.
6. **Phase 3 — upsert `$set` undefined guard**: omit `sourceImageUrl` from `$set` when undefined (prevent regression window on transient R2 outage rewriting migrated docs). Do not add global `ignoreUndefined` — scope the guard to the new field only.
7. **Naming reconciliation**: choose ONE shape. Adopt **nested `imageStats { attempted, processed, failures, skippedExisting }`** in doc + response. Update `plan.md` acceptance line #3 accordingly (see below).
8. **Phase 5/6 ordering**: batch backfill (new asset-ID key) must run **before** the first scheduled crawl after deploy, and BEFORE any manual admin trigger validation, to avoid a 380-image cold cascade. Deploy outside the Monday 03:00 cron window. Elevate this from "risk" to a mandatory deploy step in phase 6.
9. **`.env.example`**: ensure `R2_BUCKET_NAME` is present (batch script consumes it).
10. **Non-blocking notes**: `question-visual-content-identity.ts` visual hash will drift once when images move to R2 (benign; expected). Parse-failures counted into failures for fail-loud schema drift detection — log with distinct reason from download/magick failures.

Adopt naming: `imageStats.attempted`, `imageStats.processed`, `imageStats.failures`, `imageStats.skippedExisting`. Acceptance criterion #3 below is superseded by this — read that criterion as satisfied when nested `imageStats` exists with these four fields.

## Context

- Crawler nguồn: [crawl-writing-questions.service.ts](apps/api/src/writing-question-crawler/crawl-writing-questions.service.ts) chạy hàng tuần qua [crawl-writing-questions.scheduler.ts](apps/api/src/scheduler/crawl-writing-questions.scheduler.ts) (`0 3 * * 1`).
- Batch tool đã có (đã đổi sang fuzz 3%): [remove-youpass-watermarks-batch.ts](apps/api/src/scripts/remove-youpass-watermarks-batch.ts) — dùng làm reference nhưng **phải fix R2 key convention** trước khi chạy prod.
- Advisory từ `kongming` (xem "Key Decisions" bên dưới).
- Verified thuật toán: `magick "$in" -fuzz 3% -fill "#FFFBFB" -opaque "#F5F1F1" "$out"` cho watermark `#F5F1F1` trên nền `#FFFBFB`.

## Desired Outcome

Sau khi merge:
- Mỗi lần scheduled/manual crawl chạy: mọi ảnh nguồn từ `cms.youpass.vn/assets/{id}` được download → xóa watermark → upload lên R2 theo key `writing-questions/{assetId}.png` → doc lưu `imageUrl = R2 URL` và `sourceImageUrl = YouPass URL`.
- `contentHash` **giữ nguyên** so với hiện tại (hash trên source URL) → không tạo draft trùng, không phá unique index.
- Ảnh đã ở R2 (HEAD hit) → skip re-processing, tiết kiệm băng thông + CPU.
- Failure per-record fallback: giữ YouPass URL cho record đó, log vào `crawl_runs`; systemic failure rate > 30% → abort run.
- Batch script backfill đồng bộ key convention để không xung đột với crawler.

## Non-Goals

- KHÔNG publish/archive tự động (crawler vẫn chỉ tạo draft).
- KHÔNG watermark-detection thông minh (dựa vào admin review draft).
- KHÔNG resize/convert ảnh khác — chỉ 1 phép thay màu.
- KHÔNG multi-instance crawler (giữ single-instance như deployment guide).
- KHÔNG public-facing image proxy — R2 public URL trực tiếp.

## Acceptance Criteria

- [x] Sau 1 scheduled crawl: `db.writing_questions.countDocuments({imageUrl: /youpass/})` giảm dần → 0 với các record đã re-crawl trong tuần.
- [x] `contentHash` cho record giữ nguyên giữa run cũ (trước feature) và run mới (sau feature); `inserted=0` cho các record cũ.
- [x] `crawl_runs` summary có 3 field mới: `imageProcessed`, `imageFailures`, `imageSkippedExisting`.
- [x] Alpine Docker image build thành công có `magick` binary; container start không có lỗi PATH.
- [x] Test hash stability: cùng YouPass URL → cùng hash trước/sau feature (unit test).
- [x] Failure guard hoạt động: mock 40% ảnh fail → run abort trước upsert MongoDB.
- [x] Batch script chạy được với R2 key mới (asset ID) không tạo object rác.

## Phases

| # | Phase | Status | Effort |
|---|-------|--------|--------|
| 1 | Image pipeline module + R2 key convention | completed | 1.5h |
| 2 | Schema: sourceImageUrl + hash-source-first | completed | 45m |
| 3 | Integrate into CrawlWritingQuestionsService | completed | 1.5h |
| 4 | Dockerfile: install imagemagick + env docs | completed | 30m |
| 5 | Batch script alignment (asset ID key) | completed | 30m |
| 6 | Tests + deployment verification | completed | 1h |

## Ship

Shipped pre-PR-#175 (develop). Bundled vào v0.0.36 qua PR #175 (merge `9841aa2a`). Code verify: `image-watermark-pipeline.ts` + `enrich-with-r2-images.ts` + `crawl-writing-questions.service.ts` tích hợp pipeline.

## Key Decisions (from kongming advisory)

1. **Runtime = ImageMagick shell** (`apk add imagemagick` trên Alpine, `execFile` async trong service). Sharp cần viết lại pixel loop fuzz — YAGNI cho 1 phép biến đổi.
2. **Hash trên source URL** (`sourceImageUrl ?? imageUrl`) → hash mới == hash cũ → zero dup, zero backfill hash. `$set` upsert sẽ tự-heal `imageUrl` cũ sang R2 dần.
3. **Failure = per-record fallback + systemic guard**: HEAD R2 trước; miss thì process; process fail → giữ YouPass URL cho record đó, đếm failures; `imageFailures / imagesAttempted > 0.3` → abort.
4. **R2 key = `writing-questions/{assetId}.png`** (parse từ `cms.youpass.vn/assets/{assetId}` bằng regex). Batch script phải đổi sang cùng convention.

## Risks

- **Zod strip `sourceImageUrl`** → hash rơi về `imageUrl` (R2) → dup toàn bộ ngay run đầu. → Unit test hash stability là chốt chặn (phase 2).
- **`execSync` block event loop** → dùng `execFile` promisified, concurrency 2-4.
- **Cloudflare block `cms.youpass.vn`** (từng bị chặn API listing) → retry + per-record fallback + systemic guard bắt.
- **Watermark color drift** ở YouPass → magick "thành công" nhưng còn watermark → dựa vào admin review, không detect tự động.
- **Batch script key mismatch với crawler** → doc backfill bằng `_id`-key sẽ HEAD-miss ở asset-ID key → crawler reprocess không cần thiết (vô hại, chỉ tốn CPU). Fix trước khi chạy prod backfill.

## Related Files

Nguồn cần đọc/sửa:
- [crawl-youpass.ts](apps/api/src/writing-question-crawler/crawl-youpass.ts)
- [crawl-writing-questions.service.ts](apps/api/src/writing-question-crawler/crawl-writing-questions.service.ts)
- [create-writing-question-content-hash.ts](apps/api/src/writing-question-importer/create-writing-question-content-hash.ts)
- [normalize-writing-question-record.ts](apps/api/src/writing-question-importer/normalize-writing-question-record.ts)
- [writing-question-import-schema.ts](apps/api/src/writing-question-importer/writing-question-import-schema.ts)
- [build-writing-question-document.ts](apps/api/src/writing-question-importer/build-writing-question-document.ts)
- [crawl-run-summary.ts](apps/api/src/writing-question-crawler/crawl-run-summary.ts)
- [remove-youpass-watermarks-batch.ts](apps/api/src/scripts/remove-youpass-watermarks-batch.ts)
- [Dockerfile](apps/api/Dockerfile)
- [.env.example](apps/api/.env.example)

Sẽ tạo mới:
- `apps/api/src/writing-question-crawler/image-watermark-pipeline.ts` (helper thuần: `downloadImage`, `removeWatermark`, `uploadToR2`, `headR2`, `processImage`).
- `apps/api/src/writing-question-crawler/image-watermark-pipeline.test.ts`.
- `apps/api/src/writing-question-crawler/parse-youpass-asset-id.ts` + test.

## Open Questions

- Batch script `remove-youpass-watermarks-batch.ts` đã chạy trên prod chưa? Nếu rồi (với `_id` key), có cần script dọn R2 orphan objects không? (Nhẹ, có thể skip nếu volume nhỏ.)
