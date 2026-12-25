# Docker Hub VPS Deploy Runbook

Last updated: 2026-10-05

## Overview

Tài liệu này mô tả flow deploy API hiện tại của WriteBuddy.

> [!IMPORTANT]
> **Tài liệu này chỉ áp dụng cho API cũ trên VPS (`apps/api`), và mọi phần về Clerk chỉ thuộc API đó.** API này vẫn phục vụ production và được giữ dự phòng 14 ngày sau khi chuyển. Web hiện tại (`apps/web`) và `apps/api-worker` dùng Better Auth, không cần biến `CLERK_*` nào: xem [README của API Worker](../apps/api-worker/README.md) và [runbook chuyển đổi](./cloudflare-migration-maintenance-runbook.md#53-chuyển-mạch-active_backend--hono--rollback).

Scope hiện tại:

- Flow này không deploy web. Merge vào `main` có thể vẫn làm web production được deploy từ phía Cloudflare; xem [mục 5.1 của runbook chuyển đổi](./cloudflare-migration-maintenance-runbook.md#51-cổng-tiền-điều-kiện-pre-cutover-gates).
- Push lên `main` test, build, publish Docker image, rồi tự deploy SHA đó lên VPS khi job publish thành công và `PRODUCTION_MONGODB_DB_NAME` đã set.
- Production DB gate dùng Actions variable `PRODUCTION_MONGODB_DB_NAME` (push) hoặc input `confirm_database` (`workflow_dispatch` redeploy).
- `workflow_dispatch` vẫn dùng để redeploy một SHA đã publish sẵn mà không rebuild.
- Docker image publish lên Docker Hub repo `vinhth102/writebuddy-api`.
- VPS chạy Docker Compose tại `/opt/writebuddy` (API + MongoDB only; không còn Redis service / `REDIS_URL`).
- Caddy public ingress: `https://api.writebuddy.io.vn` -> `localhost:9001`.
- API port `9001` chỉ bind loopback: `127.0.0.1:9001`, không public trực tiếp.

## Deploy Flow

```mermaid
flowchart TD
  A["Push API change to main"] --> B["Run pnpm run test:ci"]
  B --> C["Build linux/amd64 image"]
  C --> D["Publish latest and immutable SHA tags"]
  D --> E["Auto deploy exact SHA to VPS"]
  E --> F["Confirm DB matches PRODUCTION_MONGODB_DB_NAME"]
  F --> G["Deploy exact SHA with rollback tag"]
  G --> H["Health and version checks"]
  H --> I["Caddy serves production API"]
  J["Manual workflow_dispatch redeploy"] --> E
```

Vocabulary migration and the optional sample-framework prewarm are **not** part of this deploy job; run them from the sections below when a release needs them.

## Current Image Contract

GitHub Actions builds and pushes:

```text
vinhth102/writebuddy-api:latest
vinhth102/writebuddy-api:<github-sha>
vinhth102/writebuddy-api:buildcache
```

VPS Compose keeps the repository contract:

```bash
WRITEBUDDY_API_IMAGE=vinhth102/writebuddy-api:latest
```

The manual deploy checks that repository, but overrides the tag with the requested immutable SHA for pull, DB confirmation, deploy, and health/version checks. If VPS `.env` points to another repository, deploy stops before changing the API container.

## GitHub Setup

Required Actions variable:

| Name | Value |
| --- | --- |
| `DOCKERHUB_USERNAME` | `vinhth102` |
| `PRODUCTION_MONGODB_DB_NAME` | Exact production `MONGODB_DB_NAME` used for auto-deploy DB confirmation |

Required Actions secrets:

| Name | Purpose |
| --- | --- |
| `DOCKERHUB_TOKEN` | Docker Hub token with push access to `writebuddy-api` |
| `VPS_HOST` | VPS IP or DNS |
| `VPS_USER` | SSH user that can run Docker Compose in `/opt/writebuddy` |
| `VPS_SSH_KEY` | Private SSH key for `VPS_USER` |
| `DISCORD_WEBHOOK_URL` | Optional Discord incoming webhook URL for API deploy success/failure notifications |

Optional manual workflow inputs (`workflow_dispatch` redeploy only):

| Name | Purpose |
| --- | --- |
| `release_sha` | Full 40-character lowercase commit SHA already published by a `main` push |
| `confirm_database` | Exact production `MONGODB_DB_NAME`; overrides `PRODUCTION_MONGODB_DB_NAME` for that run |

Notes:

- `environment: production` is not enabled yet.
- Add `environment: production` only after confirming the GitHub environment exists and contains the same variable/secrets.
- Do not commit Docker Hub tokens, SSH keys, or VPS `.env`.

## VPS Setup

Install Docker:

```bash
curl -fsSL https://get.docker.com | sh
mkdir -p /opt/writebuddy
cd /opt/writebuddy
```

Copy repo file:

```text
deploy/vps-docker-compose.yml -> /opt/writebuddy/docker-compose.yml
```

Create `/opt/writebuddy/.env`.

Minimum deploy-related value:

```bash
WRITEBUDDY_API_IMAGE=vinhth102/writebuddy-api:latest
```

Keep all runtime values already present. Do not rebuild `.env` from a short example during cutover. `REDIS_URL` is not required; leftover Redis containers on the VPS may be stopped/removed by the operator after cutover.

Important runtime keys normally include:

```bash
NODE_ENV=production
PORT=9001
MONGODB_URI=...
MONGODB_DB_NAME=...
OPENAI_API_KEY=...
# v0.0.48+ (still required on official v0.0.50): pin
# LEARNING_CONTENT_MODEL=gpt-5.6-luna BEFORE pulling the new image if
# /v1/models is not confirmed. Unset jumps to code default Flash.
# Rollback is SET luna — do not unset. Procedure:
# deployment-guide.md "Learning content model".
# v0.0.50 post-deploy canary / force-regen (no fleet prewarm):
# deployment-guide.md "Sample Essay Framework Rollout".
LEARNING_CONTENT_MODEL=...
# LEARNING_CONTENT_BASE_URL=...
# LEARNING_CONTENT_API_KEY=...
CLERK_SECRET_KEY=...
CLERK_PUBLISHABLE_KEY=...
# Clerk user.created webhook signing secret (Dashboard -> Configure -> Webhooks
# -> Signing Secret, whsec_...). Unset = POST /clerk-webhook fails closed (401).
CLERK_WEBHOOK_SECRET=...
# CÙNG Discord incoming-webhook URL với GitHub secret DISCORD_WEBHOOK_URL
# (Discord webhook gắn với channel — cùng URL = cùng kênh nhận thông báo deploy).
# Gửi thông báo [NEW USER] khi có người dùng đăng ký. Unset = bỏ qua gửi, im lặng.
DISCORD_WEBHOOK_URL=...
# Comma-separated Clerk user ids for Admin Ops Console (/admin).
# Empty or missing = fail-closed (no admins). Restart API after change.
ADMIN_USER_IDS=
# Comma-separated Clerk user ids for the content-editor role (/admin/questions only).
# Empty or missing = fail-closed (no content editors). Restart API after change.
CONTENT_EDITOR_USER_IDS=
SEPAY_BANK_CODE=...
SEPAY_ACCOUNT_NUMBER=...
SEPAY_API_TOKEN=...
SEPAY_WEBHOOK_KEY=...
# Email (Cloudflare Email Service). The API does not boot without this token and the
# CLOUDFLARE_ACCOUNT_ID below. Keep any existing RESEND_* values until rollback is no longer
# needed (deployment-guide.md "Email (Cloudflare Email Service)").
CLOUDFLARE_EMAIL_API_TOKEN=...
EMAIL_FROM=noreply@writebuddy.io.vn
# Absolute https web origin (no trailing slash). Required for grading report
# auto-email CTA deep links. When unset or non-https, auto-email is skipped.
WEB_APP_ORIGIN=https://app.writebuddy.vn
# Required for the YouPass crawl's watermark-removal + R2 upload step (see
# deployment-guide.md "YouPass Image Watermark Removal + R2 Storage"). A
# crawl run with a YouPass image fails loud if any of these are missing, but
# missing R2 values do not block API boot (CLOUDFLARE_ACCOUNT_ID does, email needs it).
CLOUDFLARE_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET_NAME=...
R2_PUBLIC_URL=...
```

Before promoting a release that depends on grading auto-email, confirm `/opt/writebuddy/.env` already has a valid https `WEB_APP_ORIGIN`. Before promoting a release that ships the YouPass watermark/R2 feature, confirm the R2 vars above are set AND run the `remove-youpass-watermarks-batch.ts` backfill against production before the first manual crawl on the new release (mandatory — see deployment-guide.md).

## Env-Only Recreate (pin image)

The deploy pipeline passes `WRITEBUDDY_API_IMAGE` as a per-command override and never persists it to `/opt/writebuddy/.env` (which keeps `latest`). A bare `docker compose up -d api` therefore interpolates the stale local `latest` and can silently recreate from an old image (missing routes) or downgrade production. For env-only changes (e.g. adding `CLERK_WEBHOOK_SECRET` / `DISCORD_WEBHOOK_URL`), always pin the running image:

```bash
cd /opt/writebuddy
CUR=$(docker inspect -f '{{.Config.Image}}' "$(docker compose ps -q api)")
WRITEBUDDY_API_IMAGE="$CUR" docker compose up -d api
```

## Clerk Webhook (New-User Discord Notification)

Chỉ dành cho API cũ trên VPS; `apps/api-worker` không có `/clerk-webhook`.

Setup steps for the `user.created` → Discord notification endpoint (`CLERK_WEBHOOK_SECRET` + `DISCORD_WEBHOOK_URL` above): see the "Clerk Webhook (New-User Discord Notification)" section in [deployment-guide.md](./deployment-guide.md) — create the Clerk endpoint (`user.created` only), set both keys in `/opt/writebuddy/.env`, recreate with the pinned-image command above, verify unsigned POST → 401, then send a Clerk test event and confirm the `[NEW USER]` message in the deploy channel.

## One-Time Vocabulary Cache Migration

Issue #63 changes the public pronunciation field to `phonetic` and requires canonical `/.../` values. This is a maintenance operation, not an API startup migration. Run it only with the new image already pulled, seed jobs stopped, and a verified backup.

Required order:

1. Choose the exact published SHA image and confirm `/opt/writebuddy/.env` contains the intended `MONGODB_URI` plus explicit `MONGODB_DB_NAME`.
2. **Pause auto-deploy** before stopping the API. The slim deploy job no longer runs migration dry-run, so a concurrent `main` push can still `compose up` and reopen the API during maintenance. Until migration finishes, either temporarily clear the GitHub Actions variable `PRODUCTION_MONGODB_DB_NAME` (auto-deploy skips when unset) or avoid pushing API/package changes to `main`. Re-enable auto-deploy only after migration verification and the intentional deploy/redeploy.
3. Stop/verify every vocabulary seed or writer job.
4. Stop the API container to keep the maintenance window fenced.
5. Snapshot only `vocabulary_cache` (or take a provider point-in-time snapshot) and record its timestamp.
6. Pull the exact API image to be released.
7. Run dry-run, inspect counts/conflicts/invalid rows, then run apply with exact DB confirmation.
8. Run dry-run again; it must report zero updates, zero invalid rows, and zero legacy-field documents.
9. With auto-deploy still paused, run the deploy workflow manually with the same SHA and confirmed DB (or restore `PRODUCTION_MONGODB_DB_NAME` and redeploy only after migration verification), then perform the authenticated rewrite replay smoke before reopening traffic.

Example commands (replace only environment-managed values; never paste secrets into this document):

```bash
cd /opt/writebuddy
set -euo pipefail
RELEASE_SHA="<full-40-character-main-sha>"
RELEASE_IMAGE="vinhth102/writebuddy-api:${RELEASE_SHA}"
EXPECTED_MONGODB_DB_NAME="<approved-production-db-name>"

WRITEBUDDY_API_IMAGE="$RELEASE_IMAGE" docker compose pull api
MONGODB_DB_NAME="$(
  WRITEBUDDY_API_IMAGE="$RELEASE_IMAGE" docker compose run --rm --no-deps \
    --entrypoint sh api -c 'printf "%s" "$MONGODB_DB_NAME"'
)"
test -n "$MONGODB_DB_NAME"
test "$MONGODB_DB_NAME" = "$EXPECTED_MONGODB_DB_NAME"
docker compose stop api

# Use the approved MongoDB backup/PITR procedure before this command. For the
# bundled Compose MongoDB, run the dump inside the MongoDB container so the
# internal hostname and network are available; store the archive outside the
# container before applying the migration.
docker compose exec -T mongodb mongodump --db "$MONGODB_DB_NAME" --collection vocabulary_cache --archive --gzip > "/tmp/vocabulary-cache-${MONGODB_DB_NAME}.archive.gz"

WRITEBUDDY_API_IMAGE="$RELEASE_IMAGE" docker compose run --rm --no-deps api node dist/scripts/migrate-vocabulary-cache-phonetic.js --dry-run --confirm-db "$MONGODB_DB_NAME"
WRITEBUDDY_API_IMAGE="$RELEASE_IMAGE" docker compose run --rm --no-deps api node dist/scripts/migrate-vocabulary-cache-phonetic.js --apply --confirm-db "$MONGODB_DB_NAME"
WRITEBUDDY_API_IMAGE="$RELEASE_IMAGE" docker compose run --rm --no-deps api node dist/scripts/migrate-vocabulary-cache-phonetic.js --dry-run --confirm-db "$MONGODB_DB_NAME"

# Keep the API stopped and auto-deploy paused. In GitHub Actions, run "Deploy API" manually with:
# release_sha=$RELEASE_SHA and confirm_database=$MONGODB_DB_NAME.
# Restore PRODUCTION_MONGODB_DB_NAME only after migration verification if you cleared it for the maintenance window.
```

The command uses per-document compare-and-set updates. If a batch is interrupted, keep the API stopped, resolve the writer/backup issue, and rerun; do not bypass the DB confirmation. Apply exits non-zero on invalid rows, CAS conflicts, or failed post-check. Use the pre-migration snapshot for rollback before reopening traffic; code rollback alone cannot recreate the removed legacy field.

Use a Mongo principal limited to the target database/collection (`find`, `update`; backup/restore permissions only for the approved operator) and redact database hostnames/IDs in shared logs.

To restore the pre-migration snapshot before reopening traffic, keep the API
stopped and stream the saved archive back into the Compose MongoDB container:

```bash
docker compose exec -T mongodb mongorestore --drop --archive --gzip < "/tmp/vocabulary-cache-${MONGODB_DB_NAME}.archive.gz"
```

Choose one permission model.

Root deploy user:

```bash
chown root:root /opt/writebuddy /opt/writebuddy/.env
chmod 700 /opt/writebuddy
chmod 600 /opt/writebuddy/.env
```

Non-root deploy user:

```bash
DEPLOY_USER="ubuntu" # replace with GitHub Actions VPS_USER
chown -R "$DEPLOY_USER:$DEPLOY_USER" /opt/writebuddy
chmod 700 /opt/writebuddy
chmod 600 /opt/writebuddy/.env
```

If Docker Hub repo is private, or to reduce pull-limit risk, login on VPS:

```bash
echo "<DOCKERHUB_READ_TOKEN>" | docker login -u vinhth102 --password-stdin
```

Use a read token. Do not paste real token into docs or shell history beyond the stdin pipe.

## Image Publish and Manual Deploy

Image publication starts when:

- A commit is pushed to `main`.

Image publication is skipped when the pushed commit message contains:

```text
[skip ci]
```

Push workflow steps:

1. Checkout repo.
2. Set up pnpm and Node.js, then install with `pnpm install --frozen-lockfile`.
3. Run `pnpm run test:ci` (workspace tests, build, and typecheck); stop before image publication on failure.
4. Validate Docker Hub config.
5. Login Docker Hub.
6. Set up Buildx.
7. Build `linux/amd64`.
8. Push `latest` and `${{ github.sha }}`.
9. Auto-deploy that exact SHA to the VPS when publish succeeds.
10. Send a non-blocking production-deploy notification when `DISCORD_WEBHOOK_URL` is configured.

`workflow_dispatch` redeploy steps:

1. Require a full `release_sha` and exact `confirm_database` (or fall back to `PRODUCTION_MONGODB_DB_NAME`).
2. SSH to `/opt/writebuddy` and verify the Compose image repository.
3. Pull the exact SHA image; never deploy `latest` implicitly.
4. Read `MONGODB_DB_NAME` from the Compose API service environment and compare it with the confirmed DB name.
5. Tag the current container image locally for rollback, deploy the SHA image, then poll `/health`.
6. Verify `/version` reports the requested SHA.
7. Roll back automatically on health/version failure; otherwise prune the rollback tag and unused images.
8. Send a non-blocking deployment notification when `DISCORD_WEBHOOK_URL` is configured.

Auto-deploy on `main` push runs the same VPS steps as redeploy, but uses `github.sha` and `PRODUCTION_MONGODB_DB_NAME`. Migration dry-run, the optional sample-framework prewarm, and vocabulary/sample feature smokes stay outside this job.

## Manual VPS Smoke Check

Run on VPS:

```bash
cd /opt/writebuddy
RELEASE_SHA="<full-40-character-main-sha>"
RELEASE_IMAGE="vinhth102/writebuddy-api:${RELEASE_SHA}"
docker compose config --images
WRITEBUDDY_API_IMAGE="$RELEASE_IMAGE" docker compose pull api
WRITEBUDDY_API_IMAGE="$RELEASE_IMAGE" docker compose up -d api
docker compose ps api
curl -fsS http://localhost:9001/health
curl -fsS http://localhost:9001/version
ss -tulpn | grep ':9001'
```

Expected:

- The running API uses the approved immutable SHA image.
- API service is running.
- `/health` returns `"ok":true` and `"mongo":"connected"`.
- `/version` returns `service`, `version`, `buildAt`, and `commit`.
- `ss` shows `127.0.0.1:9001`, not `0.0.0.0:9001`.

## External Verification

Run from outside VPS:

```bash
curl -fsS https://api.writebuddy.io.vn/health
curl -fsS https://api.writebuddy.io.vn/version
curl --max-time 8 http://116.118.9.81:9001/health
```

Expected:

- Public Caddy health succeeds.
- Public Caddy version succeeds and shows the deployed commit.
- Direct public `9001` fails.

## Docker Hub Manifest Verification

After publication, verify both tags contain the supported runtime platform:

```bash
docker buildx imagetools inspect vinhth102/writebuddy-api:latest
docker buildx imagetools inspect vinhth102/writebuddy-api:<github-sha>
```

Required platform:

- `linux/amd64`

The current VPS path intentionally publishes `linux/amd64` only.

## Rollback

Preferred rollback is a previous SHA tag:

```bash
cd /opt/writebuddy
cp .env ".env.before-rollback-$(date +%Y%m%d%H%M%S)"
chmod 600 .env .env.before-rollback-*
```

Edit only:

```bash
WRITEBUDDY_API_IMAGE=vinhth102/writebuddy-api:<previous-good-sha>
```

Then:

```bash
docker compose pull api
docker compose up -d api
curl -fsS http://localhost:9001/health
curl -fsS https://api.writebuddy.io.vn/health
```

Use old GHCR image only as fallback history, not normal rollback path.

## Troubleshooting

| Symptom | Likely Cause | Fix |
| --- | --- | --- |
| Workflow fails at Docker Hub validation | Missing `DOCKERHUB_USERNAME` or `DOCKERHUB_TOKEN` | Add variable/secret in GitHub Actions |
| Manual deploy rejects `release_sha` | Input is not a full lowercase 40-character SHA | Copy the immutable SHA tag published by the `main` workflow |
| Workflow fails before exact-image pull | VPS `.env` repository mismatch | Set `WRITEBUDDY_API_IMAGE=vinhth102/writebuddy-api:latest` |
| API restarts during vocabulary migration | Auto-deploy still enabled while API is stopped for maintenance | Pause auto-deploy (clear `PRODUCTION_MONGODB_DB_NAME` or avoid `main` pushes) before stopping the API; redeploy only after migration dry-run verification |
| Manual deploy reports DB mismatch | `confirm_database` differs from Compose service env | Verify the intended DB; do not bypass the comparison |
| SSH step cannot `cd /opt/writebuddy` | `VPS_USER` lacks directory access | Fix ownership model for `/opt/writebuddy` |
| `docker compose pull api` fails | Docker Hub auth/rate/private repo issue | Run Docker Hub login on VPS |
| Public health fails but local health works | Caddy/DNS issue | Check Caddyfile, DNS A record, Caddy logs |
| Direct `9001` succeeds externally | Port exposed publicly | Fix Compose bind to `127.0.0.1:${API_HOST_PORT:-9001}:9001` and firewall |
| `/health` passes but grading fails | `/health` only checks boot and Mongo | Smoke test grading/file/auth/payment paths separately |

## Current Gaps

- GitHub `environment: production` not enabled yet.
- Docker Hub repo visibility decision still open: public vs private.
- Authenticated rewrite replay remains an operator smoke because the workflow does not manufacture a production user/submission token.
- No automated deep smoke test for OpenAI, Clerk, email delivery, SePay, or file extraction.
- Web app deploy is separate and not covered by this runbook.

## References

- Workflow: `.github/workflows/deploy-api.yml`
- Compose template: `deploy/vps-docker-compose.yml`
- General deployment guide: `docs/deployment-guide.md`
