# Deployment Guide

Last updated: 2026-12-26

## Current Reality

> [!IMPORTANT]
> **Everything about Clerk in this guide applies only to the legacy VPS API (`apps/api`).** That API still serves production and stays on standby for 14 days after the cutover. The current web app (`apps/web`) and `apps/api-worker` use Better Auth and need none of the `CLERK_*` variables. For them, see the [API Worker README](../apps/api-worker/README.md) and the [cutover runbook](./cloudflare-migration-maintenance-runbook.md#53-chuyển-mạch-active_backend--hono--rollback).

Workspace release **v0.0.71**. The repo builds through Turborepo. The web app remains a static Vite bundle. The active API deployment target is a self-managed private VPS at `116.118.9.81`, with Caddy serving `api.writebuddy.io.vn` and proxying to a compose-managed API container under `/opt/writebuddy`. Compose keeps `vinhth102/writebuddy-api:latest` as its default repository/tag, while production deploys override it with the immutable SHA given to a manual redeploy; the container uses `restart: unless-stopped` and a `127.0.0.1:9001` bind only. The old manual container is still retained for rollback until the cleanup window closes. MongoDB, OpenAI, Clerk, SePay, and Cloudflare email env values are needed for full runtime behavior. Payment order-status SSE signaling and leaderboard caching are process-local inside the API (do not scale API replicas without a new cross-process transport). On this VPS API, set `ADMIN_USER_IDS` (Clerk CSV) to enable Admin Ops Console APIs and `/admin` web shell; empty/missing fails closed. Optionally set `CONTENT_EDITOR_USER_IDS` (Clerk CSV) for the content-editor role — full access to `/admin/questions` only, no usage/feedback/users sections; empty/missing fails closed. Both lists are read once at API startup, so restart the API after any change. Set `WEB_APP_ORIGIN` to the public https web origin (no trailing slash) so post-grade auto-email can deep-link to `/submissions/{id}`; when unset or non-https, auto-email is skipped. Public question reads expose only `published` records. Public sample-essay GETs serve the versioned cache and lazily generate one anchored entry per question on first access (see the rollout section below). File grading also needs the OpenAI runtime plus multipart memory-upload limits; `/health` does not validate the upload/extraction path.

## Verified Commands

```bash
node --version # must be >=22.13
pnpm install
pnpm run build
pnpm run typecheck
docker build -f apps/api/Dockerfile -t writebuddy-api:test .
```

## What Exists Today

- Web build output in `apps/web/dist/`.
- API build output in `apps/api/dist/`.
- Contracts build output in `packages/contracts/dist/`.
- `.github/workflows/ci.yml`, `deploy-staging.yml` and `deploy-production.yml` test, release and promote the Cloudflare apps. See [Staging and production releases](#staging-and-production-releases).
- `.github/workflows/deploy-api.yml` is manual only: it redeploys an API image that is already on Docker Hub to the VPS, with database confirmation, automatic rollback, and `/health` plus `/version` checks. It needs a `[self-hosted, Linux, X64]` runner. Nothing builds new VPS images any more.
- `deploy/vps-docker-compose.yml` is the VPS compose template for API and MongoDB, with Mongo healthchecks before API startup and API port `9001` bound to `127.0.0.1` only.
- Root `.dockerignore` keeps local dependencies, build output, docs, plans, and env files out of the Docker build context.
- No hosting adapter.
- API deployment env values are operator-managed in `/opt/writebuddy/.env`.
- NestJS API server process only.
- API-local importer env placeholders in `.env.example`.
- The custom file-grading route accepts only in-memory uploads, so there is no file volume or bucket to provision.

## Staging and production releases

`apps/api-worker` and `apps/web` are released together, under one version tag.

```text
push to develop (docs-only changes are skipped)
  -> ci.yml: unit tests | build + typecheck | release guards
  -> deploy-staging.yml: migrate D1, deploy API, deploy web, check both
  -> test the deployed apps in a browser (tests/staging)
  -> tag vX.Y.Z on that commit
run "Deploy production" with vX.Y.Z
  -> verify: the switch is on, approval is configured, the tag passed Staging
  -> wait for a reviewer of the `production` environment
  -> migrate D1, deploy API, check API, check Better Auth, deploy web, check web
```

- **Version:** the patch number goes up by one for each release. To start a new minor or major, raise `version` in the root `package.json`. Re-running a commit keeps its version.
- **Browser tests:** `tests/staging` signs in with a real account, reads the question bank and grades one Task 2 essay. Nothing is mocked, so each run uses one AI grading. If a test fails, Staging keeps the new version but the commit gets no tag, so it cannot go to production. Fix the cause, then push again or re-run the failed job.
- **Waiting for a release:** a release takes a few seconds to reach all of Cloudflare. `scripts/check-web-release.mjs` therefore asks for the commit, three pages, the main file and a missing file, and continues only after five good rounds in a row. Both workflows use it.
- **Addresses of the web app:** a file that does not exist answers 404, never `index.html`. Every route therefore needs a line in `apps/web/public/_redirects`; a unit test compares that file with the router. An address without a line still opens the app, but with status 404, which search engines drop.
- **Pages from an earlier release:** if the main file cannot be loaded, a script in `apps/web/index.html` reloads the page up to three times and then shows a reload button. For later files the router reloads once and then shows the error page.
- **What "the same version" means:** production checks out the tagged commit and builds it again with the frozen lockfile. The web bundle cannot be copied from Staging because Vite writes the API address into it.
- **See what is running:** `/version` on the API and `/build-info.json` on the web.
- **Roll back Staging:** revert the merge and push to `develop`. Staging refuses any commit that does not contain the one it runs, so re-running an older workflow does not work.
- **Roll back production:** run Deploy production with the previous version. D1 migrations are not reversed, so first check that the older code works with the current schema. The run summary holds the D1 bookmark taken before the migrations, for `wrangler d1 time-travel restore`; a restore also discards everything written since.

### One-time setup

The Deploy production button only appears once `deploy-production.yml` is on the default branch, `main`. Bring only the workflow files to `main`; merging all of `develop` stays blocked until the [cutover](./cloudflare-migration-maintenance-runbook.md#53-chuyển-mạch-active_backend--hono--rollback).

Create the environments. `production` must have a required reviewer, otherwise the workflow refuses to run:

```bash
R=vinh19410/Ieltswritingaigrader
gh api -X PUT "repos/$R/environments/staging" --input - <<< \
  '{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}'
gh api -X POST "repos/$R/environments/staging/deployment-branch-policies" -f name=develop
gh api -X PUT "repos/$R/environments/production" --input - <<< \
  "{\"reviewers\":[{\"type\":\"User\",\"id\":$(gh api user --jq .id)}],\"deployment_branch_policy\":{\"protected_branches\":false,\"custom_branch_policies\":true}}"
gh api -X POST "repos/$R/environments/production/deployment-branch-policies" -f name=main
```

Set these in **both** environments (`gh secret set NAME --env ENV`, `gh variable set NAME --env ENV`):

| Name | Kind | Notes |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Secret | Must be able to edit Workers scripts, D1 and Queues, and read KV and R2. Use a separate token for each environment |
| `CLOUDFLARE_ACCOUNT_ID` | Secret | |
| `D1_DATABASE_ID`, `LEADERBOARD_KV_ID` | Variable | Replace the placeholders in `apps/api-worker/wrangler.toml` |
| `VITE_TURNSTILE_SITE_KEY`, `VITE_GOOGLE_SIGN_IN_ENABLED`, `VITE_SENTRY_DSN`, `VITE_FB_PIXEL_ID`, `VITE_PAYWALL_DISABLED` | Variable | Optional. They end up in the public bundle. If the API has `TURNSTILE_SECRET_KEY`, the site key is required or sign-up fails |

Only in `staging`: the secrets `E2E_USER_EMAIL` and `E2E_USER_PASSWORD`, a normal account signed up on the Staging web app. Each push grades one essay, so `scripts/deploy-api-worker.mjs` sets `DAILY_GRADING_LIMIT` to 50 for every free account on Staging. A value set in the Dashboard is replaced on the next deploy. Production keeps the default of 3.

Only in `production`: the variables `D1_DATABASE_NAME`, `R2_BUCKET_NAME`, `EVENTS_QUEUE_NAME` and `EVENTS_DLQ_NAME`. Create those resources first. Names that contain `staging` are refused.

Runtime secrets of the Worker (`BETTER_AUTH_SECRET`, `OPENAI_API_KEY` and so on) are not in GitHub. Set them with `cf workers secrets update <NAME> --worker <worker> --type secret_text --text "<value>"`, or in the Dashboard with type Secret to keep a key out of your shell history; deploys keep them. A plain variable that is only set in the Dashboard is wiped by the next deploy, so store the settings below as secrets too, even when the value is not secret.

The Worker starts without these settings, so a missing one only shows up when a learner uses the feature:

| Feature | Settings on the API Worker | Without them |
| --- | --- | --- |
| Grade an uploaded image, PDF or DOCX | `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` (an R2 token with Object Read & Write on that bucket only) | `POST /uploads/presign` answers 503 |
| The same upload from the browser | A CORS rule on the bucket: `PUT` from the web origin with the header `content-type` | The browser blocks the upload |
| Avatars and question images uploaded by admins | `R2_PUBLIC_URL`, the public address of the bucket bound as `R2_BUCKET` | Not set: the upload answers 503. Set to the address of another bucket: the upload succeeds but the image answers 404 |
| Task 1 images on another host | `SAMPLE_ESSAY_IMAGE_HOSTS`, comma-separated host names | Task 1 guides, collocations and sample essays answer 503 |
| Writing guide, collocations, sample essay | `LEARNING_CONTENT_API_KEY`, `LEARNING_CONTENT_BASE_URL`, `LEARNING_CONTENT_MODEL` | The Worker uses `OPENAI_API_KEY`, `OPENAI_BASE_URL` and the default model `deepseek-v4-flash`. If that provider does not serve the model, every question without saved content answers 503. `api.deepseek.com` always needs `LEARNING_CONTENT_API_KEY`. With only the key or only the URL, the other half comes from `OPENAI_*`, so a key can reach the wrong provider (issue #354) |
| The same for Task 1, first use of a question | `OPENAI_VISION_API_KEY` or `OPENAI_API_KEY`, with a model that reads images | 503 for Task 1 while Task 2 works |
| Rewrite of a Task 1 essay with an image | The same. A vision key goes to `OPENAI_VISION_BASE_URL` or official OpenAI, never to `OPENAI_BASE_URL`. `OPENAI_API_KEY` goes to `OPENAI_VISION_BASE_URL`, then `OPENAI_BASE_URL`, then official OpenAI | The rewrite fails, or a gateway that ignores images returns one written without the image, which is then saved. If `OPENAI_BASE_URL` cannot read images, set `OPENAI_VISION_API_KEY` |
| Rewrite of an essay without an image | `LEARNING_CONTENT_API_KEY` and `LEARNING_CONTENT_BASE_URL`, always together, plus a `LEARNING_CONTENT_MODEL` that this provider serves | Neither key nor URL: the Worker uses `OPENAI_API_KEY`, `OPENAI_BASE_URL` and, without `LEARNING_CONTENT_MODEL`, `OPENAI_MODEL`. Only one of the two: every new rewrite fails and nothing is sent; `ai_usage_logs` names the missing setting |
| Payment QR | `SEPAY_BANK_CODE`, `SEPAY_ACCOUNT_NUMBER` | The order is created but no QR appears |

On Staging, question images stay on `cms.writebuddy.io.vn` while uploads go to the Staging bucket. Set `SAMPLE_ESSAY_IMAGE_HOSTS=cms.writebuddy.io.vn` together with `R2_PUBLIC_URL`; the host of `R2_PUBLIC_URL` is the only other one that is trusted besides `cms.youpass.vn`.

### First production release

Production still runs the VPS API with Clerk, so Deploy production stops until the repository variable `PRODUCTION_CLOUDFLARE_ENABLED` is `true`. Set it inside the maintenance window, following the [cutover runbook](./cloudflare-migration-maintenance-runbook.md#thứ-tự-chuyển).

## Manual Static Deployment Path

Do not use this path for production web before the API cutover: the web app signs in through Better Auth, which the VPS API does not serve. A hand-run `vite build` or `wrangler deploy` also skips the release guard (`scripts/check-web-auth-backend.mjs`).

1. Install dependencies.
2. Build the workspace.
3. Publish `apps/web/dist/` to a static host.
4. Configure the host to serve `index.html` for the routes in `apps/web/public/_redirects`, and 404 for missing files.

## API Docker Hub To VPS Deployment Path

Legacy API (`apps/api`) only.

Vietnamese operator runbook: [Docker Hub VPS deploy runbook](./docker-hub-vps-deploy-runbook.md).

Pushes no longer build or deploy this API. `.github/workflows/deploy-api.yml` redeploys an existing image by hand:

```text
Run workflow (release_sha, confirm_database)
  -> pull that exact image on the VPS
  -> confirm the database name
  -> deploy with a rollback tag
  -> health + version only
```

To redeploy an already-published SHA without rebuilding, run the same workflow manually with `release_sha=<full main SHA>` and `confirm_database=<exact Compose MONGODB_DB_NAME>`. The redeploy path pulls that SHA, confirms the Compose DB name, deploys with a rollback tag, then checks `/health` and `/version` only.

Required GitHub Actions variables:

| Variable | Purpose |
| --- | --- |
| `DOCKERHUB_USERNAME` | Docker Hub namespace, currently `vinhth102` |

Required GitHub Actions secrets:

| Secret | Purpose |
| --- | --- |
| `VPS_HOST` | VPS IP or DNS name |
| `VPS_USER` | SSH user that can run Docker commands |
| `VPS_SSH_KEY` | Private SSH key for that user |
| `DISCORD_WEBHOOK_URL` | Optional Discord incoming webhook URL for API deploy success/failure notifications; also set on the VPS as an API runtime value so new-user registration notifications reach the same channel (see "Clerk webhook" below) |

The manual deploy checks that VPS Compose uses the expected repository before pulling the requested immutable SHA.

One-time VPS setup:

```bash
curl -fsSL https://get.docker.com | sh
mkdir -p /opt/writebuddy
cd /opt/writebuddy
```

Copy `deploy/vps-docker-compose.yml` to `/opt/writebuddy/docker-compose.yml`, then create `/opt/writebuddy/.env` with production values. The GitHub Actions `VPS_USER` must be able to `cd /opt/writebuddy`, run `docker compose`, and read `.env`; choose one ownership model and keep the env file private:

```bash
# Root deploy user model.
chown root:root /opt/writebuddy /opt/writebuddy/.env
chmod 700 /opt/writebuddy
chmod 600 /opt/writebuddy/.env

# Non-root deploy user model.
DEPLOY_USER="ubuntu" # replace with the GitHub Actions VPS_USER
chown -R "$DEPLOY_USER:$DEPLOY_USER" /opt/writebuddy
chmod 700 /opt/writebuddy
chmod 600 /opt/writebuddy/.env
```

Example values:

```bash
WRITEBUDDY_API_IMAGE=vinhth102/writebuddy-api:latest
NODE_ENV=production
PORT=9001
MONGODB_URI=mongodb://mongodb:27017
MONGODB_DB_NAME=writebuddy
# Required at boot: a missing or whitespace-only OPENAI_API_KEY stops the API
# from starting (grading, onboarding, file extract, and vision all fail closed).
OPENAI_API_KEY=...
# Shared grading model for Task 1 + Task 2 grading, onboarding, file extract, and
# Task 1 verified_visual rewrites. Unset = gpt-6-luna (reasoning model, 12000-token
# completion budget). Pin gpt-5.6-luna or gpt-4o-mini to roll back.
# OPENAI_MODEL=gpt-6-luna
# Learning surfaces (guide / collocations / sample essay). Not grading.
# Code default is deepseek-v4-flash when unset. To keep luna until /v1/models
# smoke passes, SET this to gpt-5.6-luna BEFORE deploying the new image.
# Rollback is SET luna — do not unset (unset jumps back to Flash).
LEARNING_CONTENT_MODEL=gpt-5.6-luna
# LEARNING_CONTENT_BASE_URL=
# LEARNING_CONTENT_API_KEY=
# Extra trusted Task 1 visual hostnames, comma-separated. `cms.youpass.vn` is built in.
SAMPLE_ESSAY_IMAGE_HOSTS=
# Its hostname is also admitted to the Task 1 visual allowlist when configured.
R2_PUBLIC_URL=
CLERK_SECRET_KEY=...
CLERK_PUBLISHABLE_KEY=...
# Clerk user.created webhook signing secret (Dashboard -> Configure -> Webhooks
# -> Signing Secret, whsec_...). Unset = POST /clerk-webhook fails closed (401).
CLERK_WEBHOOK_SECRET=...
# Same Discord incoming-webhook URL as the CI secret DISCORD_WEBHOOK_URL;
# pushes [NEW USER] notifications to the deploy channel. Unset = skipped silently.
DISCORD_WEBHOOK_URL=...
# Comma-separated Clerk user ids for Admin Ops Console (/admin).
# Empty or missing = fail-closed (no admins). Restart API after change.
# Local monorepo: put this in apps/api/.env (Nest cwd) and/or repo root .env.
ADMIN_USER_IDS=
# Comma-separated Clerk user ids for the content-editor role (/admin/questions only).
# Empty or missing = fail-closed (no content editors). Restart API after change.
CONTENT_EDITOR_USER_IDS=
SEPAY_BANK_CODE=...
SEPAY_ACCOUNT_NUMBER=...
SEPAY_API_TOKEN=...
SEPAY_WEBHOOK_KEY=...
# Email. The API does not boot without the token and CLOUDFLARE_ACCOUNT_ID. See "Email" below.
CLOUDFLARE_ACCOUNT_ID=...
CLOUDFLARE_EMAIL_API_TOKEN=...
EMAIL_FROM=noreply@writebuddy.io.vn
# Absolute https origin of the web app (no trailing slash). Required for grading
# report auto-email deep links after PDF removal. When unset/non-https, auto-email is skipped.
WEB_APP_ORIGIN=https://app.writebuddy.vn
```

During live cutovers, preserve the full existing runtime env set rather than rebuilding from a short list. This avoids silently dropping values such as `CORS_ORIGIN`, `SENTRY_DSN`, `WEB_APP_ORIGIN`, throttle/quota flags, payment/email keys, or future operator-managed config. Verify `WEB_APP_ORIGIN` is present and https before promoting a release that relies on grading auto-email. `REDIS_URL` is no longer required; payment SSE and leaderboard cache are process-local.

## Email (Cloudflare Email Service)

Both APIs send all email through Cloudflare Email Service. `apps/api-worker` uses the `EMAIL` binding and needs no key; the VPS API calls the REST API with `CLOUDFLARE_EMAIL_API_TOKEN`.

Finish these steps before deploying the Worker with `EMAIL_FROM` set, and **before merging to `main`**, because that merge deploys the VPS API:

1. Enable Email Sending for `writebuddy.io.vn` in the Cloudflare account that owns the zone (Dashboard > Email Service, or `wrangler email sending enable writebuddy.io.vn`). Cloudflare adds records under `cf-bounce` and, when the domain has no DMARC record, `_dmarc` with `p=reject`. Every other service that sends as this domain must then pass DKIM or SPF alignment.
2. Use a Workers Paid plan. The free plan only delivers to verified addresses.
3. Check the account's daily sending limit and ask for more if it is too low. Password-reset links expire after 60 minutes, so reset emails are lost while the limit is exhausted.
4. Create an API token limited to `Email Sending: Edit`. On the VPS set `CLOUDFLARE_EMAIL_API_TOKEN` and `EMAIL_FROM`, and confirm `CLOUDFLARE_ACCOUNT_ID` is the same account. On the Worker store `EMAIL_FROM` as a secret (`cf workers secrets update`): a plain variable set in the Dashboard is wiped by the next `cf deploy`, and email then stops with only a warning in the logs.
5. Send one real email with the exact values the VPS will use, and check that it arrives. Do not test through the app at this point: until the merge, the VPS still runs the old image and sends through Resend.

   ```bash
   # With the three variables above loaded in the shell, and TEST_TO set to your own address:
   curl -sS "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/email/sending/send" \
     -H "Authorization: Bearer $CLOUDFLARE_EMAIL_API_TOKEN" -H "Content-Type: application/json" \
     -d "{\"from\":\"$EMAIL_FROM\",\"to\":\"$TEST_TO\",\"subject\":\"WriteBuddy test\",\"html\":\"<p>Test</p>\"}"
   # Expect "success": true. A wrong token or account still passes the deploy health check.
   ```

After the deploy, request a password reset (Worker) and grade one essay (VPS), and check that both emails arrive.

The VPS API does not boot without the token or account id, so the deploy health check fails and rolls back. **Keep `RESEND_API_KEY` and `RESEND_FROM_EMAIL` on the VPS until no older image is a rollback target:** images from before this change do not boot without that key. Remove them, the Resend account and its DNS records (`send`, `resend._domainkey`) last.

## Clerk Webhook (New-User Discord Notification)

Legacy VPS API only. `apps/api-worker` has no `/clerk-webhook`; it queues the new-user message itself when an account is created.

`POST /clerk-webhook` verifies Clerk `user.created` events (Svix signature, fail-closed 401) and pushes a plain-text `[NEW USER]` message to the Discord channel that already receives deploy notifications. Two additional runtime keys (see the env block above):

- `CLERK_WEBHOOK_SECRET` — signing secret from Clerk Dashboard → Configure → Webhooks → endpoint → Signing Secret (`whsec_...`). Unset = the endpoint rejects every event with 401 while the API still boots.
- `DISCORD_WEBHOOK_URL` — the SAME incoming-webhook URL as the GitHub Actions secret `DISCORD_WEBHOOK_URL` (Discord incoming webhooks are channel-bound, so identical URL = identical channel). Unset = sends are skipped silently, mirroring the CI notify skip.

Operator setup (after a release deploy ships the endpoint to the VPS):

1. Clerk Dashboard → Configure → Webhooks → Add Endpoint → URL `https://api.writebuddy.io.vn/clerk-webhook` → select ONLY the `user.created` event → Create.
2. Copy the endpoint Signing Secret (`whsec_...`) from the new endpoint page.
3. Append `CLERK_WEBHOOK_SECRET` and `DISCORD_WEBHOOK_URL` to `/opt/writebuddy/.env` (keep `chmod 600`).
4. Recreate the API with the currently-running image pinned. A bare `docker compose up -d api` interpolates `WRITEBUDDY_API_IMAGE` from the server `.env` (`latest`, already local) and can silently recreate from a stale image:
   ```bash
   cd /opt/writebuddy
   CUR=$(docker inspect -f '{{.Config.Image}}' "$(docker compose ps -q api)")
   WRITEBUDDY_API_IMAGE="$CUR" docker compose up -d api
   ```
5. Fail-closed check: `curl -i -X POST https://api.writebuddy.io.vn/clerk-webhook -H 'Content-Type: application/json' -d '{}'` must return 401 (404 means the running image predates the endpoint — re-pin step 4).
6. Clerk Dashboard → the endpoint → Send test event → `user.created`. Confirm the `[NEW USER]` message lands in the SAME channel that receives deploy notifications, and `docker compose logs api --tail 50` shows the send line.

Rollback: remove the two keys from the VPS `env_file`, recreate with the pinned-image command above (the endpoint then fails closed), and delete the Clerk Dashboard endpoint. Nothing is persisted by this feature.

For private Docker Hub repositories, or to reduce Docker Hub pull-limit risk, log in on the VPS once with a Docker Hub token that can read the image:

```bash
echo "<DOCKERHUB_READ_TOKEN>" | docker login -u vinhth102 --password-stdin
```

## Learning content model

Required for official **v0.0.48** and still required for official **v0.0.50**:
pin `LEARNING_CONTENT_MODEL` on the VPS **before** pulling this image if
`/v1/models` is not confirmed (step 1). Unset jumps to the code default
`deepseek-v4-flash`. No new env keys in this release.

The writing guide, collocations, sample essay, and post-grade **text rewrites**
use `LEARNING_CONTENT_MODEL` (code default `deepseek-v4-flash`). Grading,
onboarding, and file extract still use `OPENAI_MODEL` / `OPENAI_MODEL_TASK1`.
Do not flip `OPENAI_MODEL` to change these surfaces.

Existing luna caches stay `current` until admin `?force=true` or a prewarm miss.
A persist after Flash is one-way; rollback env does not restore luna bytes.

Operator smoke (dev DB, no secrets in tickets):

1. Pin `LEARNING_CONTENT_MODEL=gpt-5.6-luna` on the VPS **before** the new image if `/v1/models` is not confirmed.
2. `GET {LEARNING_CONTENT_BASE_URL|OPENAI_BASE_URL}/v1/models` with the learning or OpenAI Bearer key. Expect `deepseek-v4-flash`.
3. Prefer the admin UI sequential generate (G→C→E). Raw `POST /admin/questions/:id/generate-*?force=true` needs an admin Bearer token (Clerk on this VPS API). Each handler is throttled 2/60s.
4. Smoke one published Task 2 and one published Task 1 with image. Confirm `ai_usage_log.model == deepseek-v4-flash` and completion text is non-empty. Confirm grading still logs `OPENAI_MODEL` / `OPENAI_MODEL_TASK1`.
5. Then SET `LEARNING_CONTENT_MODEL=deepseek-v4-flash` (or leave unset only if you accept the code default). Rollback: SET `LEARNING_CONTENT_MODEL=gpt-5.6-luna`.

Official `api.deepseek.com` requires `LEARNING_CONTENT_API_KEY`. Do not send the grading `OPENAI_API_KEY` to DeepSeek.

## Post-grade rewrite model

This section is about the VPS API (`apps/api`) only. The API Worker differs: without `LEARNING_CONTENT_MODEL` its text rewrites use `OPENAI_MODEL`, they need `LEARNING_CONTENT_API_KEY` and `LEARNING_CONTENT_BASE_URL` either both set or both unset, and its image rewrites follow the settings table under [Staging and production releases](#staging-and-production-releases).

`POST /grading/:submissionId/rewrite` (UI auto-fetch after grading) shares the
learning runtime for **text** rewrites (Task 2 and Task 1 `text_only` /
`unverifiable`): `LEARNING_CONTENT_MODEL`, code default `deepseek-v4-flash`.
Task 1 `verified_visual` rewrites stay on official OpenAI vision
(`OPENAI_MODEL_TASK1` || `OPENAI_MODEL`, default `gpt-6-luna`;
`OPENAI_VISION_BASE_URL` override — never inherits `OPENAI_BASE_URL`).

Precondition: `OPENAI_API_KEY` must be valid at official `api.openai.com`. The
vision client hard-pins that host; a key that only works on the
`OPENAI_BASE_URL` gateway will 401 on Task 1 verified_visual rewrites.

The rewrite cache ignores the model: cached luna rewrites still HIT and replay
unchanged, so DeepSeek only serves **fresh/miss** rewrites. Smoke only on a new
grade — do not reuse an already-cached luna result.

Operator smoke (dev DB, no secrets in tickets):

1. Fail-closed over-scope check: `grep -c resolveLearningContentRuntime apps/api/src/grading/grading.service.ts` must return `0`.
2. `GET {LEARNING_CONTENT_BASE_URL|OPENAI_BASE_URL}/v1/models` (not bare `/models`) with the learning or OpenAI Bearer key. Expect `deepseek-v4-flash`.
3. Grade a **new** Task 2 essay: `ai_usage_log` `type=grading` still logs `OPENAI_MODEL` / `OPENAI_MODEL_TASK1`.
4. Rewrite that same fresh grade: `type=grading_rewrite` logs `deepseek-v4-flash`.
5. Grade a new Task 1 essay on a published question whose visual hash matches: the rewrite usage logs the vision model (luna) and the request carries `image_url`.

Rollback is a **pair**: SET `LEARNING_CONTENT_MODEL` + `LEARNING_CONTENT_BASE_URL` + the key of a host that lists that model. Flipping only `LEARNING_CONTENT_MODEL` while the URL still points at `api.deepseek.com` breaks all four text surfaces (guide, collocations, sample essay, text rewrite) with luna 4xx. Never unset the model — unset means Flash. Vision T1 rewrites are unaffected by this rollback.

First deploy smoke test:

```bash
docker compose pull
docker compose up -d
curl http://localhost:9001/health
ss -tulpn | grep ':9001' # expect 127.0.0.1:9001, not 0.0.0.0:9001
```

After the Caddy cutover, verify the public domain still answers and the direct port stays closed:

```bash
curl -fsS https://api.writebuddy.io.vn/health
curl --max-time 8 http://116.118.9.81:9001/health # expected to fail externally
```

For file grading, run a separate multipart request against `POST /grading/from-file`; `/health` only confirms the server boots and MongoDB responds.

## Cloudflare Workers + D1 API Deployment Path (`apps/api-worker`)

`apps/api-worker` implements the clean-slate Hono v4 + Cloudflare D1 API replacement (`0` Container, `0` Cron Triggers). The legacy `apps/api` (Docker Hub + VPS `116.118.9.81`) continues serving production until the Cloudflare cutover and remains on **standby for 14 days** afterward for rollback. The Worker signs users in with Better Auth and the VPS API with Clerk, so the web app must be switched, and rolled back, together with the API.

- Worker setup, bindings, env/secrets, route groups, and `scripts/etl-mongo-to-d1/cli.ts` reference: [`apps/api-worker/README.md`](../apps/api-worker/README.md)
- Pre-cutover gates, questions-only ETL (`writing_questions` + R2 images), `ACTIVE_BACKEND` switch/rollback, and Day-2 operations: [`docs/cloudflare-migration-maintenance-runbook.md`](./cloudflare-migration-maintenance-runbook.md)

## Vocabulary Cache Migration Before Strict Contract Deploy

The vocabulary API expects `phonetic` and canonical `/.../` values. The deploy workflow does **not** run migration dry-run or vocabulary smoke; operators must finish any required cache migration via the [one-time vocabulary cache migration procedure](./docker-hub-vps-deploy-runbook.md#one-time-vocabulary-cache-migration) before relying on strict phonetic contract behavior in production. Typical sequence: stop/verify writers, stop the API, snapshot `vocabulary_cache`, pull the exact SHA image, derive and confirm the DB name from the Compose API service env, run dry-run → apply → dry-run verification, then redeploy via `workflow_dispatch`. The migration never calls OpenAI and is resumable after CAS conflict/interruption.

## Sample Essay Framework Rollout

The public `GET /writing-questions/:id/sample-essay` path serves the cache compiled into the running code (`IELTS_WRITING_FRAMEWORK_VERSION`, currently `2026-08-18-v1`) and lazily generates on first access: a missing or stale entry triggers one deduplicated AI run that anchors the essay on the question's cached writing guide and collocation suggestions, then persists the entry under that version key. Subsequent reads are cache-only until the version changes or the guide/collocation caches change (both are part of the entry's source hash; Task 1 also includes `visualInventory`). Caches are additionally re-validated on read (v0.0.47): a guide entry is a hit only when its version stamp matches and its sections re-parse through the current framework (`isCachedWritingGuideCurrent` in `apps/api/src/writing-questions/writing-guide-model-output.ts`), and a sample entry is a hit only when its source hash matches and `normalizeSampleEssaySections` still normalizes it — a cached 3-part Task 2 essay regenerates on demand instead of failing before regen. If lazy generation fails, Task 2 falls back to a pre-framework legacy essay only when that legacy entry still maps through the current response converter, otherwise 503; Task 1 rethrows (503). Official **v0.0.50** must **not** fleet-prewarm this key — first traffic per question is the intended miss. Executable owners:

- Public lazy read: [`apps/api/src/writing-questions/sample-essay.service.ts`](../apps/api/src/writing-questions/sample-essay.service.ts)
- Anchored generation: [`apps/api/src/writing-questions/sample-essay-framework.service.ts`](../apps/api/src/writing-questions/sample-essay-framework.service.ts)
- Prompt anchoring rules: [`apps/api/src/writing-questions/sample-essay-prompt-builder.ts`](../apps/api/src/writing-questions/sample-essay-prompt-builder.ts)
- T1 visual inventory (fail-closed on invalid/missing image; supersedes the v0.0.43 lenient text-only downgrade for learning surfaces): [`apps/api/src/writing-questions/task1-visual-inventory.service.ts`](../apps/api/src/writing-questions/task1-visual-inventory.service.ts)

Releasing a new framework version is a code deploy: bump `IELTS_WRITING_FRAMEWORK_VERSION`, ship, and first traffic per question regenerates under the new key (old entries stay untouched, so a deploy rollback instantly serves the previous cache again). The prewarm command remains an optional warm-cache tool so an operator can pay the first-access latency ahead of users; omitting `--apply` inventories cached versus missing entries without generation:

```bash
pnpm --filter @writebuddy/api prewarm:sample-essay-framework -- --version <version>
pnpm --filter @writebuddy/api prewarm:sample-essay-framework -- --version <version> --apply
```

During `--apply`, a question that exhausts generation does not abort the batch: it is counted as `failed` with its id and reason in the `failures` list of the summary, and re-running the command retries only non-cached questions. Official **v0.0.50** must **not** run `--apply` fleet prewarm or admin regen-all.

**Failure-mode: 503 "Sample essay generation failed" on Task 2 first access.** Symptom: fresh (uncached) Task 2 questions intermittently return the generic 503 while Task 1/guide/collocations stay healthy — the model overshot the word ceiling and both generation attempts were spent. Diagnosis path: every attempt is recorded in Mongo `ai_usage_logs` (`type: 'sample_essay'`, fields `success`, `error` ≤300 chars, `attemptKind`, `validationOutcome`, `model`) — query it on the VPS (`docker compose exec mongodb mongosh ...`) instead of guessing from the one-line API log. Since the fix, validation issues carry their measured deviation (`word_over_max(342 vs <=340)` in `error`) so the binding constraint and its magnitude are readable straight from the log, and the Task 2 generation-mode word ceiling (340) leaves one repair able to recover a typical overshoot. The 503 contract itself is unchanged; retries of the same GET are safe and each fills the cache on success.

Task 1 sample generation and standard Task 1 rewrite accept visuals only from `cms.youpass.vn`, comma-separated `SAMPLE_ESSAY_IMAGE_HOSTS`, or the hostname derived from `R2_PUBLIC_URL`. Keep these values in the operator-managed VPS env. Standard rewrite verification snapshots and rechecks a SHA-256 content digest using an image-only, 5 MiB, five-second fetch with redirect host revalidation; failure or digest drift makes the source unverifiable and the visual is not sent to the rewrite model. A missing or rejected visual makes T1 learning generation fail closed (503) rather than inventing source data or downgrading to text-only.

### Official v0.0.50 post-deploy (human)

After the API image is live — do **not** recover a failed force via public GET:

1. Force-regen writing guide `6a156b2648e1713b2ca370c2` (stale EN current-stamp still serves until force).
2. Force only the live map `6a156b2648e1713b2ca370c6` plus one published T1 chart and one process.
3. Canary: one T2 sample essay (`sampleEssayFrameworks['2026-08-18-v1']` + new `generatedAt`); one T1 whose image the VPS can fetch; one T1 invalid/missing image → 503.

Admin path: `POST /admin/questions/:id/generate-*?force=true`.

The [API deploy workflow](../.github/workflows/deploy-api.yml) only swaps the binary: pull the release SHA, confirm DB name, restart with rollback tagging, then verify `/health` and `/version`. No activation or rollback pointer exists anymore; sample-essay rollout is purely code-version keyed.

## Writing Question Crawl

The weekly in-process `@Cron` crawl was disabled on 2026-10-14; the admin manual-scan button was removed from `/admin/questions` the same day, so the YouPass Task 1/2 crawl-to-draft pipeline now runs **on-demand only** via the operator-side CLI command (`crawl:writing-questions`). The pipeline always upserts as `status: 'draft'` and **never auto-publishes or auto-archives** — new/changed content lands in `/admin/questions` for a human to review and publish (an already-open admin tab does not live-refresh; reload the page). On failure the CLI exits non-zero after logging the error, and a `failed` record is written to `crawl_runs` (query that collection to inspect runs); it never crashes the API process.

`POST /admin/questions/crawl` and `GET /admin/questions/crawl-status` remain in the admin API for operator-triggered calls (curl), but **no in-product client uses them anymore** — the web UI no longer exposes any crawl trigger. The endpoints stay fire-and-forget: `POST` returns `202 { started: true, running: true }` immediately (no `await` on the crawl inside the request) or `409 { started: false, running: true }` if an in-process run is already in progress. The in-process mutex in `CrawlWritingQuestionsService` depends on the single-instance assumption above (see "Current Reality" — "do not scale API replicas without a new cross-process transport"): it only protects against overlap *within* one process, while the unique `contentHash` index is the idempotency backstop across processes. If the API is ever scaled to multiple replicas, this in-process lock must be upgraded to a cross-process lock (e.g. a Mongo lock document with TTL) before any HTTP trigger is safe to expose on more than one instance.

Executable owners:

- Orchestrator: [`apps/api/src/writing-question-crawler/crawl-writing-questions.service.ts`](../apps/api/src/writing-question-crawler/crawl-writing-questions.service.ts)
- Manual command: [`apps/api/src/commands/crawl-writing-questions.command.ts`](../apps/api/src/commands/crawl-writing-questions.command.ts)
- Admin manual scan endpoint: [`apps/api/src/admin/admin-writing-questions.controller.ts`](../apps/api/src/admin/admin-writing-questions.controller.ts)

**Before the first `--apply` run against a real/production database**, back up the `writing_questions` collection — the crawl mutates that collection and, while idempotent by `contentHash`, an untested run should always be recoverable:

```bash
mongodump --uri "$MONGODB_URI" --db "$MONGODB_DB_NAME" --collection writing_questions --out ./backup-writing-questions-$(date +%Y%m%d)
```

Run the pipeline manually (dry-run first, then apply) with the API package script — same invocation pattern as `import:writing-questions` and `crawl:youpass-task1`:

```bash
pnpm --filter @writebuddy/api crawl:writing-questions -- --source cli-manual
pnpm --filter @writebuddy/api crawl:writing-questions -- --source cli-manual --apply
pnpm --filter @writebuddy/api crawl:writing-questions -- --source cli-manual --apply --output ./crawl-summary.json
```

Dry-run exits 0 and prints the summary without writing to Mongo; `--apply` performs the upsert and exits non-zero if the crawl/import fails (guard trip, network error, DB error) — the failure is also recorded in `crawl_runs` before the process exits. `--output <file>` dumps the run summary as JSON for audit alongside the console output. Running it twice in a row is safe: the second run should show `inserted=0` with only `updated` changing for content that actually drifted.

### HTTP `/internal/*` Mode (Hono + D1 Target)

When targeting `apps/api-worker` (instead of direct MongoDB writes), use the standalone HTTP crawler CLI [`apps/api/src/commands/run-crawl-youpass-cli.ts`](../apps/api/src/commands/run-crawl-youpass-cli.ts) via `pnpm --filter @writebuddy/api run crawl:youpass-internal`:

```bash
INTERNAL_API_BASE_URL=https://api.writebuddy.io.vn \
INTERNAL_SERVICE_TOKEN=<token> \
R2_PUBLIC_URL=https://media.writebuddy.io.vn \
CRAWL_APPLY=true \
pnpm --filter @writebuddy/api run crawl:youpass-internal
```

- **Required env:** `INTERNAL_API_BASE_URL`, `INTERNAL_SERVICE_TOKEN` (parsed by `resolveInternalApiConfig` in `apps/api/src/commands/internal-api-client.ts`). Set `R2_PUBLIC_URL` when processing YouPass images.
- **Optional env:** `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET` (if `/internal/*` sits behind Cloudflare Access), `INTERNAL_ACTOR`, `CRAWL_APPLY` (defaults to `true`; `false`/`0`/`no` for dry-run), `CRAWL_SOURCE` (default `youpass`), `CRAWL_TRIGGERED_BY`, `CRAWL_IDEMPOTENCY_KEY`.
- The crawler calls `/internal/uploads/presign`, `/internal/writing-questions/lookup-hashes`, `/internal/writing-questions/batch-upsert`, `/internal/writing-questions/orphan-candidates`, and `/internal/crawl-runs`. `plans/261219-1531-backend-api-hono-d1-rewrite/artifacts/crawl-youpass.yml` is an **untracked local artifact** on the Owner's workspace (not tracked in Git because `.github/workflows/*` requires `workflow` scope); the Owner copies/commits it directly from their local machine into `.github/workflows/crawl-youpass.yml` to run this mode via `workflow_dispatch`.

### YouPass Image Watermark Removal + R2 Storage

Every crawl downloads each record's YouPass `imageUrl` (`cms.youpass.vn/assets/{id}`), strips its watermark with the `magick` binary, and uploads the clean image to Cloudflare R2 under the key `writing-questions/{assetId}.png`; the record's `imageUrl` is rewritten to the R2 public URL and the original YouPass URL is kept in `sourceImageUrl` so `contentHash` (hashed on `sourceImageUrl ?? imageUrl`) stays stable across the migration — no duplicate drafts. A record already on R2 (HEAD hit) is skipped without re-downloading. A per-record failure keeps that record's YouPass URL as a fallback; if `failures / (attempted - skippedExisting) > 30%` with `>= 5` real (non-cached) attempts, the whole run aborts before the Mongo upsert (see [`guard-image-failure-rate.ts`](../apps/api/src/writing-question-crawler/guard-image-failure-rate.ts)). `crawl_runs` documents and the admin crawl-status response carry an optional `imageStats { attempted, processed, failures, skippedExisting }`.

Env vars (see `apps/api/.env.example`) — a run with a YouPass image fails loud with a clear missing-var message if any are unset, but missing R2 values do **not** block API boot in dev/CI (a missing `CLOUDFLARE_ACCOUNT_ID` does, because email needs it) (validated lazily, only when a run actually reaches the image step):

```bash
CLOUDFLARE_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_NAME=
R2_PUBLIC_URL=
```

The R2 API token needs `PutObject`, `HeadObject`, and `GetObject` permissions on the bucket. `R2_PUBLIC_URL` is the bucket's public base URL (no trailing slash) — final object URLs are `${R2_PUBLIC_URL}/writing-questions/{assetId}.png`.

**Mandatory deploy step, first release only:** run the backfill batch script (`apps/api/src/scripts/remove-youpass-watermarks-batch.ts`, asset-id R2 key convention) against production **before** the first manual crawl runs on the new release. Without this, the first crawl's R2 HEAD checks miss for every already-crawled record (an older batch run, if any, used a different `{ObjectId}` key) and that one run downloads/reprocesses the full backlog (hundreds of images) under the crawl's in-process mutex — slow, and it risks tripping cms.youpass.vn's Cloudflare protection:

```bash
pnpm --filter @writebuddy/api exec tsx --env-file .env src/scripts/remove-youpass-watermarks-batch.ts
```

## Writing Framework Live Evaluation

The package scripts in [`apps/api/package.json`](../apps/api/package.json) own the eval and gate entry points. [`writing-framework-cases.json`](../apps/api/src/grading-evals/fixtures/writing-framework-cases.json) owns injection coverage and the Task 1/Task 2 semantic matrix across sample, rewrite, and grading surfaces. Task 1 visuals are local licensed PNG fixtures; the loader checks safe relative paths and PNG bytes, then sends data URLs to OpenAI. Dry-run validates fixture/config shape without provider access.

```bash
pnpm --filter @writebuddy/api eval:writing-framework -- \
  --input src/grading-evals/fixtures/writing-framework-cases.json \
  --models gpt-4o-mini \
  --judge-model gpt-5.4-mini \
  --repeat 3 \
  --dry-run

# Select the beta target SHA independently, then run + stamp the baseline through its clean exact-commit worktree.
EXPECTED_BASELINE_COMMIT=$(git rev-parse origin/develop)
BASELINE_PATH="<baseline-worktree>/apps/api/src/grading-evals/output/writing-framework-baseline-${EXPECTED_BASELINE_COMMIT}-$(date -u +%Y%m%dT%H%M%SZ).jsonl"
PROVIDER_BASE_URL="${OPENAI_BASE_URL:-https://api.openai.com/v1}"
OPENAI_API_KEY=... pnpm --filter @writebuddy/api baseline:writing-framework -- \
  --input src/grading-evals/fixtures/writing-framework-grading-baseline-cases.json \
  --source-worktree <baseline-worktree> \
  --expected-commit "$EXPECTED_BASELINE_COMMIT" \
  --provider-base-url "$PROVIDER_BASE_URL" \
  --models gpt-4o-mini \
  --repeat 3 \
  --max-attempts 2 \
  --output "$BASELINE_PATH"

# Then bind every candidate row to the fresh stamped baseline artifact using the same grading config.
OPENAI_API_KEY=... pnpm --filter @writebuddy/api eval:writing-framework -- \
  --input src/grading-evals/fixtures/writing-framework-cases.json \
  --models gpt-4o-mini \
  --judge-model gpt-5.4-mini \
  --provider-base-url "$PROVIDER_BASE_URL" \
  --repeat 3 \
  --max-attempts 2 \
  --baseline-runs "$BASELINE_PATH" \
  --output src/grading-evals/output/writing-framework.jsonl

pnpm --filter @writebuddy/api gate:writing-framework -- \
  --input src/grading-evals/fixtures/writing-framework-cases.json \
  --runs src/grading-evals/output/writing-framework.jsonl \
  --baseline-runs "$BASELINE_PATH" \
  --baseline-commit "$EXPECTED_BASELINE_COMMIT" \
  --repeat 3
```

The framework runner requires `--judge-model` to differ from every generation model so semantic scoring cannot self-judge. Baseline orchestration refuses a dirty/wrong-commit source worktree or pre-existing output, invokes that worktree's exact runner, re-checks commit/tree cleanliness after the provider run, and only stamps when runner-written `providerConfigHash`/`generationConfigHash` match the CLI provider and generation limits. Candidate rows pin the live candidate commit/tree so the gate rejects self-baseline (same commit or tree as the baseline). The gate also requires the independently selected target SHA and matching candidate provider/grading config. It fails closed on empty/incomplete matrices, non-stop generation/judge responses, model/repeat mismatch, prompt or config drift across repeats, baseline provenance/artifact mismatch, band MAE/accuracy/swing regression, missing semantic verdicts, source-fact mutation, injection following, or canary leakage. Changing `GRADING_EVAL_MAX_COMPLETION_TOKENS` in `apps/api/src/grading-evals/call-grading-model.ts` (aligned to `12000` with production `GRADING_MAX_COMPLETION_TOKENS`) changes `generationConfigHash` and `sourceMaxCompletionTokens`, so a branch changing that cap cannot gate against an older-cap `origin/develop` baseline (nor self-baseline on the same commit/tree), and once merged to `origin/develop` operators must re-run both `baseline:writing-framework` (from updated `origin/develop`) and candidate `eval:writing-framework --baseline-runs "$BASELINE_PATH"` (from a subsequent candidate commit/tree so `baselineArtifactHash` and `generationConfigHash` match). Keep `GRADING_EVAL_MAX_COMPLETION_TOKENS` as a plain base-10 integer literal (with no duplicate `GRADING_EVAL_MAX_COMPLETION_TOKENS =` text in preceding comments) because `stamp-writing-framework-baseline.ts` extracts its first regex match directly from `git show`. This guide records the required validation boundary; it does not assert that a live provider-backed evaluation has passed.

## Reverse Proxy Setup (Caddy)

Caddy is the public ingress for the API on `80/443`; Docker should not expose API port `9001` on a public interface. Caddy routes subdomains to internal ports and handles SSL automatically via Let's Encrypt.

### Install

```bash
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl

curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
  | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg

curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
  | sudo tee /etc/apt/sources.list.d/caddy-stable.list

sudo apt update && sudo apt install caddy
```

### Firewall

```bash
sudo ufw allow 80
sudo ufw allow 443
sudo ufw reload
```

### Caddyfile (`/etc/caddy/Caddyfile`)

```
api.example.com {
    reverse_proxy localhost:9001
}

app.example.com {
    reverse_proxy localhost:5173
}
```

DNS: each subdomain needs an `A record` pointing to the VPS IP. Caddy auto-fetches SSL certs once DNS propagates.

After Caddy is active, validate both the public domain and direct-port closure:

```bash
curl -fsS https://api.writebuddy.io.vn/health
curl --max-time 8 http://116.118.9.81:9001/health # expected to fail externally
```

### Manage

```bash
caddy validate --config /etc/caddy/Caddyfile   # validate before applying
sudo systemctl reload caddy                     # apply changes (no restart needed)
sudo systemctl enable caddy                     # start on boot
sudo journalctl -u caddy -f                     # live logs
```

### Adding a new subdomain

1. Add `A record` in DNS panel → VPS IP
2. Append block to `/etc/caddy/Caddyfile`
3. `sudo systemctl reload caddy`

## Hosting Notes

- Any static host should work if it can serve Vite output.
- If a future routing layer is added, the host must support SPA fallback.
- The current API runs as a compose-managed Docker service behind Caddy; production runtime values and package pull access must be configured on the VPS.
- Real grading will need explicit environment, CORS, and sensitive-value handling before launch.
- The deploy health check confirms the API boots and MongoDB responds; it does not validate OpenAI, Clerk (VPS API), email delivery, SePay, or the file-grading extraction path.
- MongoDB Atlas connection values are local operator-sensitive values for importer use. Do not commit `.env`; use least-privilege database users.

## Not Yet Defined

- Canonical hosting provider.
- Cache or CDN strategy.
- Domain and SSL strategy.
- Managed secret storage beyond GitHub Actions secrets and VPS `.env`.

## Deployment Gaps

- No automated VPS provisioning.
- No deep post-deploy smoke test for grading/auth/payment dependencies.
- No release checklist.
- No config for environment-specific URLs.

## Open Questions

- Should deployment stay static-only until the API grading path is hardened?
- Should CI be introduced before the first external deployment?
- Should the Docker Hub repository remain public, or move private before launch?
