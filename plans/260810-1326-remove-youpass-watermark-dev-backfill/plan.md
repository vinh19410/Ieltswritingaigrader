---
title: "Remove YouPass Watermark — Dev Backfill (313 drafts)"
description: "Chạy remove-youpass-watermarks-batch.ts trên dev cluster để backfill tất cả writing_questions có imageUrl YouPass sang R2 watermark-free"
status: completed
priority: P2
effort: 1h
tags: [backfill, watermark, youpass, r2, dev-only, ops]
created: 2026-08-10
---

# Remove YouPass Watermark — Dev Backfill (313 drafts)

## Overview

User báo cáo **313 bài draft** hiện có trên dev DB với watermark YouPass (`imageUrl` khớp `/youpass/`). Task này là **ops-only backfill** — chạy script batch đã có sẵn [`remove-youpass-watermarks-batch.ts`](../../apps/api/src/scripts/remove-youpass-watermarks-batch.ts) trên dev cluster để convert `imageUrl` từ `cms.youpass.vn/assets/{id}` → R2 URL sạch watermark, đồng thời lưu `sourceImageUrl` = URL gốc.

**KHÔNG có code change.** Đây là operation task, chạy 1 script Node.js đã verified qua unit test và đã được integrate với live crawler cùng key convention `writing-questions/{assetId}.png`.

## Scope

**In-scope:**
- Verify dev MongoDB URI (KHÔNG được trỏ prod).
- Verify R2 env vars (`CLOUDFLARE_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`) load được từ `apps/api/.env`.
- Count docs khớp filter `{ imageUrl: { $regex: /youpass/ } }` — confirm ~313.
- Chạy `remove-youpass-watermarks-batch.ts` với concurrency=10 (mặc định).
- Post-run: verify count → 0, spot-check 3-5 docs xác nhận `imageUrl` là R2 URL và `sourceImageUrl` giữ URL gốc YouPass.

**Non-goals:**
- KHÔNG chạy trên prod (dev-only theo yêu cầu user).
- KHÔNG backup DB (script chỉ update 2 field, idempotent qua HEAD-hit R2; rollback = re-crawl).
- KHÔNG tạo npm script mới trong package.json (invoke trực tiếp qua `tsx`).
- KHÔNG chạy song song crawler đang active (scheduled cron `0 3 * * 1` — chọn thời điểm ngoài cửa sổ đó, nhưng dev không có scheduler chạy thường xuyên).
- KHÔNG modify script logic — nếu discover bug thì open issue riêng.

## Constraints

- **Dev env only** — verify `MONGODB_URI` không phải prod cluster trước khi chạy.
- **R2 bucket là shared dev/prod resource** (theo scope note trong README: "Other services in the dev `.env` — SePay, Resend, R2 — may still hold production tokens"). Backfill upload lên R2 sẽ tạo objects `writing-questions/{assetId}.png` public. Vì key convention idempotent (HEAD hit skip), chạy lại lần 2 sẽ skip 100%.
- ImageMagick (`magick` binary) **phải có trong PATH** của môi trường chạy (macOS: `brew install imagemagick`).
- Node.js >=22.13 (theo `engines`); dùng `tsx` để run TS trực tiếp.

## Acceptance Criteria

- [x] Trước run: `youpass_total=884`, `youpass_strict=884`, `already_migrated_before=0` (actual > user estimate ~313).
- [x] Final residual error rate 25/884 = 2.83% ≤ 5% (after re-runs; run1 alone was 8.3%).
- [x] Invariant hold: 25 + 859 == 884.
- [x] Spot-check 3 docs: `imageUrl` R2 + `sourceImageUrl` YouPass.
- [x] Browser eyeball 2/3 clean; 1 residual color-drift watermark documented (non-blocking).
- [x] Report: `reports/backfill-report-20260810-1400.md`.

## Phases

| # | Phase | Status | Effort |
|---|-------|--------|--------|
| 1 | [Verify dev env and count](./phase-01-verify-dev-env-and-count.md) | Completed | 15m |
| 2 | [Run backfill script](./phase-02-run-backfill-script.md) | Completed | 20m |
| 3 | [Post-verify and report](./phase-03-post-verify-and-report.md) | Completed | 15m |

## Risks

- **`MONGODB_URI` vô tình trỏ prod** → mutate prod data. Mitigation: Phase 1 step 3 hard prod-guard bằng `DEV_HOST_MARKER` env var — script `process.exit(1)` nếu host không chứa marker (không dựa vào eyeball).
- **`R2_PUBLIC_URL` có trailing slash** → `buildPublicUrl` nối `${publicUrl}/${key}` sẽ tạo double-slash → doc lưu URL bị hỏng. Mitigation: Phase 1 step 3 verify trailing slash guard.
- **R2 credentials là prod credentials** (shared theo README) → objects upload vào prod bucket. Đây là **behavior mong muốn** (dev drafts point sang R2 objects giống prod), nhưng cần confirm với user một lần trước khi upload. Object namespace `writing-questions/` không xung đột.
- **ImageMagick missing trên máy dev** → script fail 100% ở step removeWatermark. Mitigation: Phase 1 verify `which magick` trước khi vào phase 2.
- **Watermark color drift ở 1 số ảnh YouPass** → magick "thành công" nhưng còn watermark. Mitigation: Phase 3 spot-check bằng browser eyeball 3 URL (admin review draft cuối cùng vẫn là failsafe).
- **Concurrent scheduled crawl chạy đồng thời** → cả 2 process update cùng doc (last-write-wins). Dev không có scheduler active thường xuyên; nếu có thì tắt trước khi run.
- **Regex `/youpass/` không anchor** → docs có imageUrl chứa "youpass" nhưng không đúng schema `cms.youpass.vn/assets/{id}` sẽ parse-fail → count vào errors. Mitigation: Phase 1 báo trước "error floor" = `youpass_total - youpass_strict`.
- **Concurrency 10 (batch script) cao hơn live crawler 3** → có thể bị `cms.youpass.vn` (qua Cloudflare) rate-limit / 403 / 429. Mitigation: Phase 2 abort criteria bắt pattern lặp `HTTP 403/429`, Ctrl+C, chờ 5-10 phút, chạy lại (HEAD-hit skip).
- **`updatedAt` bulk overwrite** → hàng loạt docs có cùng timestamp; admin UI sort theo `updatedAt` sẽ thấy nhóm drafts "vừa sửa". Benign, ghi vào report.
- **Baseline pollution invariant** → live crawler đã migrate 1 số docs từ trước (`sourceImageUrl:/youpass/` != 0). Mitigation: Phase 1 record `already_migrated_before` để phase 3 dùng delta thay vì absolute.

## Related Files

Đọc:
- [remove-youpass-watermarks-batch.ts](../../apps/api/src/scripts/remove-youpass-watermarks-batch.ts) — script sẽ chạy.
- [image-watermark-pipeline.ts](../../apps/api/src/writing-question-crawler/image-watermark-pipeline.ts) — pipeline module.
- [apps/api/.env](../../apps/api/.env) — env vars (KHÔNG commit, chỉ đọc để verify).
- [README.md](../../README.md) — section "Dev Database (isolated from production)".

Sẽ KHÔNG modify file source nào. Chỉ có thể update plan phase files với kết quả thực tế.

## Resolved Decisions (2026-08-10)

- **R2 bucket = prod** (confirmed). Backfill sẽ upload ~313 objects `writing-questions/{assetId}.png` public lên prod bucket. Chấp nhận vì key convention idempotent (HEAD hit skip) và crawler live cũng đang dùng cùng bucket.
- **`DEV_HOST_MARKER = krt7zvl`** — substring nhận diện dev MongoDB cluster (có trong host URL). Phase 1 step 3 `export DEV_HOST_MARKER=krt7zvl` trước khi chạy prod-guard.

## Open Questions

None.

<!-- slug: remove-youpass-watermark-dev-backfill -->
