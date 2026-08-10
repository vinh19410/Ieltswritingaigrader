---
phase: 2
title: "Run backfill script"
status: completed
priority: P1
effort: "20m"
dependencies: [1]
---

# Phase 2: Run backfill script

## Overview

Chạy [`remove-youpass-watermarks-batch.ts`](../../apps/api/src/scripts/remove-youpass-watermarks-batch.ts) qua `tsx` với env từ `apps/api/.env`. Script sẽ query tất cả `writing_questions` có `imageUrl: /youpass/`, download → remove watermark → upload R2 → update `imageUrl`/`sourceImageUrl`. Concurrency = 10, progress log mỗi 10 docs.

## Requirements

- Chạy trong terminal foreground để theo dõi log realtime.
- Redirect output ra 1 file log để lưu lại cho báo cáo.

## Related Code Files

- Read: `apps/api/src/scripts/remove-youpass-watermarks-batch.ts`.
- Modify: **KHÔNG**. Chỉ chạy.

## Implementation Steps

1. **Chỉ tiếp tục nếu Phase 1 pass** (magick OK, env vars OK, MongoDB host confirmed dev, R2 bucket confirmed).

2. **Chạy script với log tee:**
   ```bash
   cd apps/api
   mkdir -p ../../plans/260810-1326-remove-youpass-watermark-dev-backfill/reports
   node --env-file=.env --import tsx src/scripts/remove-youpass-watermarks-batch.ts \
     2>&1 | tee ../../plans/260810-1326-remove-youpass-watermark-dev-backfill/reports/backfill-run-$(date +%Y%m%d-%H%M%S).log
   ```

3. **Theo dõi log:**
   - Line đầu: `Processing N questions with youpass watermarks...` — N = count từ phase 1.
   - Progress: `[done/total] Xs elapsed | Y img/s | Z errors` mỗi 10 docs.
   - Line cuối: `Done: N ok, M errors in T s`.

4. **Abort criteria (Ctrl+C nếu):**
   - Error rate > 30% trong 100 docs đầu (systemic failure — có thể YouPass block hoặc R2 credentials sai).
   - Log liên tục pattern `HTTP 403` hoặc `HTTP 429` từ `cms.youpass.vn` → Cloudflare/YouPass đang rate-limit hoặc block (script dùng concurrency 10, cao hơn live crawler 3). Ctrl+C, chờ 5-10 phút, chạy lại (HEAD-hit R2 skip docs đã xong).
   - Log liên tục cùng 1 error message (ví dụ ImageMagick delegate error) → dừng, fix, chạy lại.

5. **Ghi lại số liệu cuối vào section Results** — parse line cuối `Done: N ok, M errors in T s` từ log; KHÔNG dựa vào exit code (script exit 0 kể cả khi 100% docs lỗi, chỉ crash mới exit 1).

## Success Criteria

- [ ] Log file được lưu vào `plans/260810-1326-remove-youpass-watermark-dev-backfill/reports/`.
- [ ] Log có line `Done: N ok, M errors in T s` (nếu thiếu line này → script crash giữa chừng, treat as failure ngay cả khi shell exit 0).
- [ ] `N` = `youpass_total` từ phase 1 (script query đúng tập docs).
- [ ] `M / N <= 0.05` (error rate <= 5%). Nếu > 5% và không phải error floor từ phase 1 → investigate.
- [ ] KHÔNG có unhandled exception in stderr; KHÔNG có pattern lặp `HTTP 403/429`.

## Risk Assessment

- Network flake khi download từ `cms.youpass.vn` → script có `retries=1` (2 attempts total). Nếu fail rate cao → chạy lại lần 2, HEAD-hit R2 sẽ skip đa số → chỉ retry docs fail.
- ImageMagick timeout 10s per image; nếu ảnh lớn bất thường → error, mark fail, tiếp tục docs khác (per-record fallback trong pipeline).
- R2 upload timeout 15s. Cloudflare API rate limit không phải vấn đề với 313 docs @ concurrency 10.

## Results

_Điền sau khi chạy: 2026-08-10_

- Start time: 2026-08-10T13:47:22+07:00
- End time (run 1): 2026-08-10T13:53:22+07:00
- Total docs (run 1): 884
- OK (run 1): 811
- Errors (run 1): 73
- Error rate (run 1): 8.3% (> 5% → re-run)
- Log file (run 1): `reports/backfill-run-20260810-134722.log`
- Re-run 2 (default timeouts): 13 ok / 60 errors — `reports/backfill-rerun-20260810-135404.log`
- Re-run 3 (temp MAGICK_TIMEOUT=60s, source restored, no commit): 35 ok / 25 errors — `reports/backfill-rerun-timeout60-20260810-135713.log`
- **Final cumulative OK:** 859 | **remaining errors:** 25 | **final error rate:** 2.83%
