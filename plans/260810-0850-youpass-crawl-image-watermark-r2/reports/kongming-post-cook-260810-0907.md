# Kongming Post-Cook Review — YouPass Watermark + R2

Ngày: 2026-08-10 | Reviewer: kongming (fable) | Verdict: **NO-GO (1 BLOCKER, fix 1 dòng Dockerfile)**

## TL;DR

Cả 10 Red Team Corrections đã được implement đúng ý (verified trên diff, không tin report). 570 test pass, `pnpm run check` (build + typecheck toàn workspace) xanh — tự chạy lại, không trust report. Nhưng phát hiện **1 BLOCKER production mới**: Alpine 3.22 tách delegate JPEG/WebP của ImageMagick ra subpackage riêng, Dockerfile chỉ cài `imagemagick` (chỉ có PNG built-in) — trong khi asset thật của YouPass là hỗn hợp PNG/JPEG/WebP (sample live 12 ảnh: 5 JPEG, 5 PNG, 2 WebP). Run crawl đầu tiên trong container sẽ fail decode >30% ảnh mới → systemic guard abort toàn bộ run. Fix: 1 dòng `apk add`.

## Verification 10 corrections (tất cả ✅, đối chiếu code)

| # | Correction | Kết quả | Bằng chứng |
|---|---|---|---|
| 1 | execFile temp-file (không execSync, không stdin pipe) | ✅ | `image-watermark-pipeline.ts:175-194` — promisified execFile, temp file in/out, timeout 10s, `finally` rm force cả 2 file |
| 2 | Bỏ bước add aws-sdk dep | ✅ | không có thay đổi `package.json` nào trong diff |
| 3 | Lazy R2 validation, API bootable không cần R2 env | ✅ | Module provider trả closure (`writing-question-crawler.module.ts:19-31`); `enrich-with-r2-images.ts:36-40` chỉ gọi `createPipeline()` khi có ≥1 ảnh YouPass; test "never invokes the image pipeline factory when no record has a YouPass image" |
| 4 | Guard formula `failures/(attempted-skippedExisting)`, ≥5 mẫu thực | ✅ | `guard-image-failure-rate.ts:17-23`; test dilution steady-state + boundary strict `>` |
| 5 | `ImporterRecord.sourceImageUrl` + contracts `imageStats` optional | ✅ | `crawl-youpass.ts:91`; `packages/contracts/src/admin-crawl-contracts.ts:23-28,50` + admin mapper pass-through + test |
| 6 | Omit `sourceImageUrl` khỏi `$set` khi undefined (scoped, không global ignoreUndefined) | ✅ | `writing-question-repository.ts:73-75` + unit test assert `!('sourceImageUrl' in setFields)` |
| 7 | Nested `imageStats {attempted, processed, failures, skippedExisting}` | ✅ | `crawl-run-summary.ts:22-27`, carried qua cả success lẫn failed summary (test cả 2 nhánh) |
| 8 | Backfill bắt buộc TRƯỚC crawl đầu tiên, deploy ngoài cửa sổ cron | ✅ | `docs/deployment-guide.md` ("Mandatory deploy step, first release only") + `docs/docker-hub-vps-deploy-runbook.md` |
| 9 | `R2_BUCKET_NAME` trong `.env.example` | ✅ | `apps/api/.env.example:46-50` (đủ 5 vars, uncommented) |
| 10 | Log parse-fail riêng biệt với download/magick fail | ✅ | `image-watermark-pipeline.ts:232-234` ("Không parse được assetId (schema drift?)") vs `:250-252` ("Xử lý ảnh thất bại") |

Hash stability: `create-writing-question-content-hash.ts` swap sang `sourceImageUrl ?? imageUrl` đúng spec; test suite có legacy-vs-migrated equality + backward-compat legacy-hash reimplementation gate. Batch script refactor dùng chung pipeline + key `writing-questions/{assetId}.png`, idempotent, `require.main` guard cho testability.

## Rủi ro mới phát hiện

### BLOCKER — Thiếu delegate JPEG/WebP trong Docker image
- **Bằng chứng:** Alpine 3.22 `imagemagick` base package chỉ dep `libpng` (PNG built-in); JPEG/WebP/TIFF/PDF... tách thành `imagemagick-jpeg`, `imagemagick-webp`, v.v. (pkgs.alpinelinux.org, v3.22/community). Dockerfile hiện chỉ `apk add --no-cache nodejs imagemagick`.
- **Thực tế live (curl HEAD cms.youpass.vn/assets/{id}, 20 ảnh sample từ trang 1/10 task1 + trang 1/8 task2):** trang 1 task1 toàn PNG, nhưng các trang khác: **5 image/jpeg, 5 image/png, 2 image/webp** trên 12 mẫu. Hỗn hợp format là chắc chắn.
- **Hệ quả:** trong container, `magick` không decode được JPEG/WebP → per-record failure. Với tỷ lệ JPEG/WebP ~50% ảnh mới → guard 30% trip → **crawl run abort toàn bộ, tuần nào cũng vậy**. Nguy hiểm hơn: nếu backfill chạy từ máy dev (ImageMagick brew có đủ delegate) thì lỗi bị che — chỉ ảnh MỚI hàng tuần fail, và khi <5 ảnh mới guard không trip → record mới âm thầm giữ watermark mãi mãi.
- **Fix (1 dòng):** `RUN apk add --no-cache nodejs imagemagick imagemagick-jpeg imagemagick-webp`. Khuyến nghị thêm bước verify deploy: `docker run --rm <image> magick identify -list format | grep -E 'JPEG|WEBP|PNG'` (thay vì chỉ `magick -version` — version không chứng minh delegate). Output luôn là PNG (outPath `.png`) nên upload ContentType `image/png` vẫn đúng sau fix.

### Các rủi ro thấp (không chặn)
- **LOW — Dry-run có side-effect upload R2:** `enrichWithR2Images` chạy trước khi importer check `apply`. Đã được chấp nhận ở plan review (upload idempotent theo key); scheduler/admin đều `apply: true`.
- **LOW — Download retry không backoff:** retry ngay lập tức (retries=1) vào host có Cloudflare protection. Batch script CONCURRENCY=10 download song song từ cms.youpass.vn — giữ như script cũ; nếu backfill prod bị 403 hàng loạt thì giảm concurrency thủ công.
- **Đã kiểm, KHÔNG phải bug:** worker loop trong `enrich-with-r2-images.ts:44-46` đọc + tăng `nextIndex` đồng bộ trước `await` → không race trên single-thread event loop. `processYoupassImage` catch-all không throw → không unhandled rejection qua `Promise.all`. Temp file cleanup trong `finally` với `rm force`. `createPipeline()` throw thiếu config được service catch → failed summary ghi vào `crawl_runs` (test cover). Constructor default param cho `imagePipelineFactory` giữ 12 unit test cũ khởi tạo trực tiếp không vỡ; mọi consumer module (scheduler/admin/commands) đều import `WritingQuestionCrawlerModule` nên token luôn resolve.

## Verdict

**NO-GO** cho tới khi Dockerfile thêm `imagemagick-jpeg imagemagick-webp` (+ cập nhật câu verify trong comment/doc sang `magick identify -list format`). Sau fix đó + test/build xanh lại: GO, không cần re-review toàn bộ.

## Assumptions

- Sample 20 asset live đại diện cho 380 câu (confidence: cao — 3 trang khác nhau, 2 task, đã thấy đủ 3 format). Nếu tồn tại format thứ 4 (GIF/AVIF), per-record fallback + guard sẽ bắt được; GIF nằm trong base package, AVIF cần `imagemagick-heic` — không thấy trong sample, không cài trước (YAGNI).
- Backfill sẽ chạy từ máy dev/CI có ImageMagick đầy đủ delegate (confidence: trung bình — runbook dùng `pnpm exec tsx`, không chạy trong container prod). Nếu chạy trong container thì BLOCKER trên áp cả backfill.

## Unresolved questions

1. Có muốn thêm `imagemagick-heic` phòng AVIF/HEIC tương lai không? (khuyến nghị: không — fail-loud per-record là đủ, thêm khi thấy thật)
