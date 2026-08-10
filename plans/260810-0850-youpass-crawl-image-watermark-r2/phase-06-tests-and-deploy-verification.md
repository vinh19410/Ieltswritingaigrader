---
phase: 6
title: "Tests + deployment verification"
status: pending
priority: P1
effort: 1h
dependencies: [3, 4, 5]
---

# Phase 6: Tests + deployment verification

## Overview
Chạy suite test đầy đủ, deploy staging/prod, verify qua manual crawl và metrics. Zero-touch verification cho hash stability.

## Requirements
- Functional:
  - Full test suite pass (`pnpm --filter @writebuddy/api test`).
  - Type check pass.
  - Manual crawl trigger từ admin UI (đã có, `/admin/crawl`) chạy thành công với `imageStats` in trong `crawl_runs` document.
  - Sau 1 manual crawl trên staging với DB đã có rows cũ (YouPass URL): `inserted` gần 0, `updated` cao (do `$set` cập nhật `imageUrl` sang R2).
- Non-functional:
  - Rollback plan: nếu detect issue → revert deploy, backfill DB không sao (schema field `sourceImageUrl` optional, không dùng thì không phá gì).

## Related Code Files
- Modify: none direct — chỉ verify.
- May touch:
  - [docs/project-changelog.md](docs/project-changelog.md) — thêm entry.

## Implementation Steps
1. `pnpm --filter @writebuddy/api test` → tất cả pass.
2. `pnpm --filter @writebuddy/api build` → tsc clean.
3. Local Docker smoke test:
   ```
   docker build -f apps/api/Dockerfile -t writebuddy-api:wm .
   docker run --rm -e MONGODB_URI=... -e R2_* ... writebuddy-api:wm node -e "require('child_process').execFileSync('magick',['-version'],{stdio:'inherit'})"
   ```
4. Deploy staging (nếu có) hoặc trực tiếp prod theo runbook.
5. Trigger manual crawl từ `/admin/crawl` (button có sẵn).
6. Verify trong Mongo:
   ```js
   db.crawl_runs.find().sort({finishedAt:-1}).limit(1)
   // check imageStats field, status=success
   db.writing_questions.countDocuments({imageUrl: /youpass/})
   // → giảm sau mỗi manual/scheduled run
   db.writing_questions.countDocuments({sourceImageUrl: {$exists: true}})
   // → tăng
   ```
7. Verify R2:
   - Cloudflare dashboard → bucket → check `writing-questions/{uuid}.png` object exists.
   - Truy cập public URL trong browser → ảnh sạch, không watermark.
8. Verify hash stability: chọn 1 record cũ có YouPass URL, ghi lại `contentHash`; sau crawl re-index, hash không đổi (record vẫn tồn tại, imageUrl đã đổi).
9. Update `docs/project-changelog.md` với entry mô tả feature + `docs/deployment-guide.md` (đã sửa phase 4).

## Success Criteria
- [ ] Test suite full pass.
- [ ] Docker build + magick version verify pass.
- [ ] Sau manual crawl trên prod: `imageStats.processed + skippedExisting >= 90%` của `attempted`, `failures < 10%`.
- [ ] Không có `inserted` bất thường (records cũ) → hash stability confirmed.
- [ ] R2 bucket có object thực tế + public URL hoạt động.
- [ ] Changelog entry landed.

## Risk Assessment
- **Risk**: Prod scheduled cron chạy trước khi manual verify → nếu bug thì dirty data trên prod. → Deploy vào cửa sổ ngoài Monday 3am, hoặc disable scheduler tạm bằng feature flag env (nếu muốn cực an toàn thêm 1 line `if (!process.env.CRAWL_ENABLED) return`; nhưng YAGNI trừ khi cần).
- **Risk**: R2 quota / cost surprise. → 20-40 ảnh/tuần × ~50KB ~ 2MB/tuần; negligible.
- **Rollback**: revert commit → schema field `sourceImageUrl` không bị dùng nữa; existing rows đã có R2 URL vẫn hoạt động (grading multimodal đã allow R2 host per multimodal-source-policy). Không cần data migration ngược.
- **Assumption**: Grading pipeline không cache YouPass URL ở đâu khác. Signal: `rg cms\.youpass\.vn apps/`. Response: kiểm tra ở phase này trước khi deploy.
