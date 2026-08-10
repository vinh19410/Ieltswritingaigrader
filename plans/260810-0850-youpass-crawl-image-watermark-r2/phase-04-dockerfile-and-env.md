---
phase: 4
title: "Dockerfile: install imagemagick + env docs"
status: pending
priority: P1
effort: 30m
dependencies: [1]
---

# Phase 4: Dockerfile: install imagemagick + env docs

## Overview
Alpine production stage cần binary `magick`. Uncomment/document env vars R2. Cập nhật deployment guide.

## Requirements
- Functional:
  - `docker build` production image có `magick` binary trong PATH.
  - Startup log không lỗi PATH check.
  - `.env.example` documents R2 vars với comment "required for scheduled YouPass crawl".
- Non-functional:
  - Image size tăng chấp nhận được (~30MB).
  - Không cài `imagemagick` vào build stage (không cần).

## Related Code Files
- Modify:
  - [apps/api/Dockerfile](apps/api/Dockerfile)
  - [apps/api/.env.example](apps/api/.env.example)
  - [.env.example](.env.example)
  - [docs/deployment-guide.md](docs/deployment-guide.md) — thêm mục "R2 setup" nếu chưa có.
  - [docs/docker-hub-vps-deploy-runbook.md](docs/docker-hub-vps-deploy-runbook.md) — note env vars.

## Implementation Steps
1. Sửa production stage `apps/api/Dockerfile`:
   ```dockerfile
   FROM alpine:3.22 AS production
   RUN apk add --no-cache nodejs imagemagick
   ```
2. Uncomment R2 vars trong `apps/api/.env.example`:
   ```
   CLOUDFLARE_ACCOUNT_ID=
   R2_ACCESS_KEY_ID=
   R2_SECRET_ACCESS_KEY=
   R2_BUCKET_NAME=
   R2_PUBLIC_URL=
   ```
   Thêm comment: `# Required for scheduled YouPass crawl image processing (see docs/deployment-guide.md)`.
3. Cùng update `.env.example` root nếu cần.
4. `docs/deployment-guide.md`: mục "YouPass Crawl Image Storage":
   - Env vars cần set.
   - Cloudflare R2 bucket + IAM key cần permissions: `PutObject`, `HeadObject`, `GetObject`.
   - Public URL format.
5. `docs/docker-hub-vps-deploy-runbook.md`: thêm bullet "khi deploy version có watermark feature, đảm bảo R2 vars đã set trên VPS `.env`".
6. Build test local: `docker build -f apps/api/Dockerfile -t writebuddy-api:test .` → `docker run --rm writebuddy-api:test magick -version`.

## Success Criteria
- [ ] `docker build` thành công không cache.
- [ ] `docker run writebuddy-api:test magick -version` in banner ImageMagick.
- [ ] Image size ghi lại (informational, không hard cap).
- [ ] Env example có mọi biến cần thiết + link doc.

## Risk Assessment
- **Risk**: Alpine ImageMagick 7 binary tên `magick`. Nếu apk chỉ có v6 (`convert`), script sẽ fail. → Check `apk info imagemagick` version; nếu chỉ v6, cần adjust code (`convert` thay vì `magick`) hoặc pin apk repo edge.
- **Risk**: R2 vars leak trong git nếu ai đó paste vào commit. → `.env.example` chỉ có placeholder rỗng.
- **Assumption**: Prod VPS `.env` được quản lý ngoài git, deploy runbook covered.
