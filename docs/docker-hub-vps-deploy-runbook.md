# Docker Hub VPS Deploy Runbook

Last updated: 2026-07-22

## Overview

Tài liệu này mô tả flow deploy API hiện tại của WriteBuddy.

Scope hiện tại:

- Web app chưa có deploy tự động trong flow này.
- API deploy tự động qua GitHub Actions khi push lên `main` hoặc chạy `workflow_dispatch`.
- Docker image publish lên Docker Hub repo `vinhth102/writebuddy-api`.
- VPS chạy Docker Compose tại `/opt/writebuddy`.
- Caddy public ingress: `https://api.writebuddy.io.vn` -> `localhost:9001`.
- API port `9001` chỉ bind loopback: `127.0.0.1:9001`, không public trực tiếp.

## Deploy Flow

```mermaid
flowchart TD
  A["Push to main or workflow_dispatch"] --> B["GitHub Actions deploy-api.yml"]
  B --> C["Install frozen pnpm dependencies"]
  C --> D["Run pnpm run test:ci"]
  D --> E["Validate Docker Hub config and login"]
  E --> F["Build multi-arch image from apps/api/Dockerfile"]
  F --> G["Push Docker Hub tags: latest and github.sha"]
  G --> H["SSH to VPS /opt/writebuddy"]
  H --> I["Check Compose image equals expected Docker Hub latest"]
  I --> J["docker compose pull api"]
  J --> K["docker compose up -d api"]
  K --> L["Poll http://localhost:9001/health"]
  L --> M["Caddy serves https://api.writebuddy.io.vn/health"]
```

## Current Image Contract

GitHub Actions builds and pushes:

```text
vinhth102/writebuddy-api:latest
vinhth102/writebuddy-api:<github-sha>
vinhth102/writebuddy-api:buildcache
```

VPS Compose must use:

```bash
WRITEBUDDY_API_IMAGE=vinhth102/writebuddy-api:latest
```

The workflow checks this before deploy. If VPS `.env` still points to another image, deploy stops before `docker compose pull api`.

## GitHub Setup

Required Actions variable:

| Name | Value |
| --- | --- |
| `DOCKERHUB_USERNAME` | `vinhth102` |

Required Actions secrets:

| Name | Purpose |
| --- | --- |
| `DOCKERHUB_TOKEN` | Docker Hub token with push access to `writebuddy-api` |
| `VPS_HOST` | VPS IP or DNS |
| `VPS_USER` | SSH user that can run Docker Compose in `/opt/writebuddy` |
| `VPS_SSH_KEY` | Private SSH key for `VPS_USER` |
| `DISCORD_WEBHOOK_URL` | Optional Discord incoming webhook URL for API deploy success/failure notifications |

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

Keep all runtime values already present. Do not rebuild `.env` from a short example during cutover.

Important runtime keys normally include:

```bash
NODE_ENV=production
PORT=9001
MONGODB_URI=...
MONGODB_DB_NAME=...
REDIS_URL=...
OPENAI_API_KEY=...
CLERK_SECRET_KEY=...
CLERK_PUBLISHABLE_KEY=...
SEPAY_BANK_CODE=...
SEPAY_ACCOUNT_NUMBER=...
SEPAY_API_TOKEN=...
SEPAY_WEBHOOK_KEY=...
RESEND_API_KEY=...
RESEND_FROM_EMAIL=...
```

## One-Time Vocabulary Cache Migration

Issue #63 changes the public pronunciation field to `phonetic` and requires canonical `/.../` values. This is a maintenance operation, not an API startup migration. Run it only with the new image already pulled, seed jobs stopped, and a verified backup.

Required order:

1. Confirm `/opt/writebuddy/.env` contains the intended `MONGODB_URI` and explicit `MONGODB_DB_NAME`; do not rely on the application default database name.
2. Stop/verify every vocabulary seed or writer job.
3. Stop the API container to keep the maintenance window fenced.
4. Snapshot only `vocabulary_cache` (or take a provider point-in-time snapshot) and record its timestamp.
5. Pull the exact API image to be released.
6. Run dry-run, inspect counts/conflicts/invalid rows, then run apply with exact DB confirmation.
7. Run dry-run again; it must report zero updates, zero invalid rows, and zero legacy-field documents.
8. Start the API, verify `/health`, then smoke `POST /vocabulary/lookup` and one rewrite replay before reopening traffic.

Example commands (replace only environment-managed values; never paste secrets into this document):

```bash
cd /opt/writebuddy
set -euo pipefail
test -n "${MONGODB_DB_NAME:?MONGODB_DB_NAME must be explicit}"
docker compose pull api
docker compose stop api

# Use the approved MongoDB backup/PITR procedure before this command. For the
# bundled Compose MongoDB, run the dump inside the MongoDB container so the
# internal hostname and network are available; store the archive outside the
# container before applying the migration.
docker compose exec -T mongodb mongodump --db "$MONGODB_DB_NAME" --collection vocabulary_cache --archive --gzip > "/tmp/vocabulary-cache-${MONGODB_DB_NAME}.archive.gz"

docker compose run --rm --no-deps api node dist/scripts/migrate-vocabulary-cache-phonetic.js --dry-run --confirm-db "$MONGODB_DB_NAME"
docker compose run --rm --no-deps api node dist/scripts/migrate-vocabulary-cache-phonetic.js --apply --confirm-db "$MONGODB_DB_NAME"
docker compose run --rm --no-deps api node dist/scripts/migrate-vocabulary-cache-phonetic.js --dry-run --confirm-db "$MONGODB_DB_NAME"

docker compose up -d api
curl -fsS http://localhost:9001/health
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

## Automatic Deploy

Deploy starts when:

- A commit is pushed to `main`.
- Or someone runs the GitHub Actions workflow manually via `workflow_dispatch`.

Deploy is skipped on push when commit message contains:

```text
[skip ci]
```

Workflow steps:

1. Checkout repo.
2. Set up pnpm and Node.js, then install with `pnpm install --frozen-lockfile`.
3. Run `pnpm run test:ci` (workspace tests, build, and typecheck); stop before image publication on failure.
4. Validate Docker Hub config.
5. Login Docker Hub.
6. Set up QEMU and Buildx.
7. Build `linux/amd64,linux/arm64`.
8. Push `latest` and `${{ github.sha }}`.
9. SSH to VPS.
10. Verify Compose image matches expected `vinhth102/writebuddy-api:latest`.
11. Pull and restart only the `api` service.
12. Poll local health until Mongo is connected.
13. Prune unused Docker images.
14. Send a non-blocking Discord notification when `DISCORD_WEBHOOK_URL` is configured.

## Manual VPS Smoke Check

Run on VPS:

```bash
cd /opt/writebuddy
docker compose config --images
docker compose pull api
docker compose up -d api
docker compose ps api
curl -fsS http://localhost:9001/health
curl -fsS http://localhost:9001/version
ss -tulpn | grep ':9001'
```

Expected:

- Images include `vinhth102/writebuddy-api:latest`.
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

After a successful deploy, verify both tags are multi-arch:

```bash
docker buildx imagetools inspect vinhth102/writebuddy-api:latest
docker buildx imagetools inspect vinhth102/writebuddy-api:<github-sha>
```

Required platforms:

- `linux/amd64`
- `linux/arm64`

If `linux/arm64` is missing, the deploy path is not fully verified.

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
| Workflow fails before `docker compose pull api` | VPS `.env` image mismatch | Set `WRITEBUDDY_API_IMAGE=vinhth102/writebuddy-api:latest` |
| SSH step cannot `cd /opt/writebuddy` | `VPS_USER` lacks directory access | Fix ownership model for `/opt/writebuddy` |
| `docker compose pull api` fails | Docker Hub auth/rate/private repo issue | Run Docker Hub login on VPS |
| Public health fails but local health works | Caddy/DNS issue | Check Caddyfile, DNS A record, Caddy logs |
| Direct `9001` succeeds externally | Port exposed publicly | Fix Compose bind to `127.0.0.1:${API_HOST_PORT:-9001}:9001` and firewall |
| `/health` passes but grading fails | `/health` only checks boot and Mongo | Smoke test grading/file/auth/payment paths separately |

## Current Gaps

- GitHub `environment: production` not enabled yet.
- Docker Hub repo visibility decision still open: public vs private.
- No automated deep smoke test for OpenAI, Clerk, Redis, Resend, SePay, or file extraction.
- Web app deploy is separate and not covered by this runbook.

## References

- Workflow: `.github/workflows/deploy-api.yml`
- Compose template: `deploy/vps-docker-compose.yml`
- General deployment guide: `docs/deployment-guide.md`
