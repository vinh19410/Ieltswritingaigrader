# Deployment Guide

Last updated: 2026-07-28

## Current Reality

Workspace release **v0.0.32**. The repo builds through Turborepo. The web app remains a static Vite bundle. The active API deployment target is a self-managed private VPS at `116.118.9.81`, with Caddy serving `api.writebuddy.io.vn` and proxying to a compose-managed API container under `/opt/writebuddy`. Compose keeps `vinhth102/writebuddy-api:latest` as its default repository/tag, while production deploys override it with the immutable SHA from the successful `main` publish (or from a manual redeploy input); the container uses `restart: unless-stopped` and a `127.0.0.1:9001` bind only. The old manual container is still retained for rollback until the cleanup window closes. MongoDB, OpenAI, Clerk, SePay, and Resend env values are needed for full runtime behavior. Payment order-status SSE signaling and leaderboard caching are process-local inside the API (do not scale API replicas without a new cross-process transport). Set `ADMIN_USER_IDS` (Clerk CSV) to enable Admin Ops Console APIs and `/admin` web shell; empty/missing fails closed. Set `WEB_APP_ORIGIN` to the public https web origin (no trailing slash) so post-grade auto-email can deep-link to `/submissions/{id}`; when unset or non-https, auto-email is skipped. Public question reads expose only `published` records. Public sample-essay GETs are cache-only; paid generation belongs to the operator prewarm command, not request traffic. File grading also needs the OpenAI runtime plus multipart memory-upload limits; `/health` does not validate the upload/extraction path.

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
- `.github/workflows/deploy-api.yml` installs with the frozen lockfile, runs `pnpm run test:ci`, builds `apps/api/Dockerfile` for `linux/amd64`, and publishes `latest` plus immutable SHA tags on pushes to `main`. After a successful publish, the same workflow auto-deploys that SHA to the VPS using `PRODUCTION_MONGODB_DB_NAME` for DB confirmation, verifies the vocabulary migration dry-run, stages and atomically activates the sample framework with the release image, deploys with rollback protection, checks `/health` and `/version`, then smokes the active public sample endpoint and vocabulary lookup. `workflow_dispatch` remains available to redeploy an already-published SHA with an explicit `confirm_database`.
- `deploy/vps-docker-compose.yml` is the VPS compose template for API and MongoDB, with Mongo healthchecks before API startup and API port `9001` bound to `127.0.0.1` only.
- Root `.dockerignore` keeps local dependencies, build output, docs, plans, and env files out of the Docker build context.
- No hosting adapter.
- API deployment env values are operator-managed in `/opt/writebuddy/.env`.
- NestJS API server process only.
- API-local importer env placeholders in `.env.example`.
- The custom file-grading route accepts only in-memory uploads, so there is no file volume or bucket to provision.

## Manual Static Deployment Path

1. Install dependencies.
2. Build the workspace.
3. Publish `apps/web/dist/` to a static host.
4. Configure the host to serve `index.html` for the SPA entry point.

## API Docker Hub To VPS Deployment Path

Vietnamese operator runbook: [Docker Hub VPS deploy runbook](./docker-hub-vps-deploy-runbook.md).

Pushes to `main` publish and deploy an API image through `.github/workflows/deploy-api.yml`:

```text
main push
  -> pnpm install --frozen-lockfile
  -> pnpm run test:ci
  -> Docker build from repo root
  -> vinhth102/writebuddy-api:latest and vinhth102/writebuddy-api:<github-sha>
  -> auto deploy exact SHA to VPS
  -> confirm DB via PRODUCTION_MONGODB_DB_NAME
  -> migration dry-run, framework activate, health/version/smoke
```

To redeploy an already-published SHA without rebuilding, run the same workflow manually with `release_sha=<full main SHA>` and `confirm_database=<exact Compose MONGODB_DB_NAME>`. The redeploy path pulls that SHA, verifies the vocabulary cache dry-run, stages and activates the sample framework with the release image, deploys with a rollback tag, then checks health, version, the active public sample endpoint, and vocabulary lookup.

Required GitHub Actions variables:

| Variable | Purpose |
| --- | --- |
| `DOCKERHUB_USERNAME` | Docker Hub namespace, currently `vinhth102` |
| `PRODUCTION_MONGODB_DB_NAME` | Exact production `MONGODB_DB_NAME` used by auto-deploy confirmation |

Required GitHub Actions secrets:

| Secret | Purpose |
| --- | --- |
| `DOCKERHUB_TOKEN` | Docker Hub access token with push access to `writebuddy-api` |
| `VPS_HOST` | VPS IP or DNS name |
| `VPS_USER` | SSH user that can run Docker commands |
| `VPS_SSH_KEY` | Private SSH key for that user |
| `DISCORD_WEBHOOK_URL` | Optional Discord incoming webhook URL for API deploy success/failure notifications |

The publish job uses Docker Hub token auth and fails fast if `DOCKERHUB_USERNAME` or `DOCKERHUB_TOKEN` is missing. The manual deploy checks that VPS Compose uses the expected repository before pulling the requested immutable SHA. Add `environment: production` only after confirming the GitHub production environment already exists and contains the Docker Hub variable/secret plus the VPS SSH secrets.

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
OPENAI_API_KEY=...
# Extra trusted Task 1 visual hostnames, comma-separated. `cms.youpass.vn` is built in.
SAMPLE_ESSAY_IMAGE_HOSTS=
# Its hostname is also admitted to the Task 1 visual allowlist when configured.
R2_PUBLIC_URL=
CLERK_SECRET_KEY=...
CLERK_PUBLISHABLE_KEY=...
# Comma-separated Clerk user ids for Admin Ops Console (/admin).
# Empty or missing = fail-closed (no admins). Restart API after change.
# Local monorepo: put this in apps/api/.env (Nest cwd) and/or repo root .env.
ADMIN_USER_IDS=
SEPAY_BANK_CODE=...
SEPAY_ACCOUNT_NUMBER=...
SEPAY_API_TOKEN=...
SEPAY_WEBHOOK_KEY=...
RESEND_API_KEY=...
RESEND_FROM_EMAIL=noreply@writebuddy.vn
# Absolute https origin of the web app (no trailing slash). Required for grading
# report auto-email deep links after PDF removal. When unset/non-https, auto-email is skipped.
WEB_APP_ORIGIN=https://app.writebuddy.vn
```

During live cutovers, preserve the full existing runtime env set rather than rebuilding from a short list. This avoids silently dropping values such as `CORS_ORIGIN`, `SENTRY_DSN`, `WEB_APP_ORIGIN`, throttle/quota flags, payment/email keys, or future operator-managed config. Verify `WEB_APP_ORIGIN` is present and https before promoting a release that relies on grading auto-email. `REDIS_URL` is no longer required; payment SSE and leaderboard cache are process-local.

For private Docker Hub repositories, or to reduce Docker Hub pull-limit risk, log in on the VPS once with a Docker Hub token that can read the image:

```bash
echo "<DOCKERHUB_READ_TOKEN>" | docker login -u vinhth102 --password-stdin
```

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

## Vocabulary Cache Migration Before Strict Contract Deploy

The vocabulary API now expects `phonetic` and canonical `/.../` values. Successful `main` publishes auto-deploy when `PRODUCTION_MONGODB_DB_NAME` is set, and the workflow refuses rollout while migration dry-run still reports updates or invalid rows. If a one-time apply is still required, follow the [one-time vocabulary cache migration procedure](./docker-hub-vps-deploy-runbook.md#one-time-vocabulary-cache-migration): stop/verify writers, stop the API, snapshot `vocabulary_cache`, pull the exact SHA image, derive and confirm the DB name from the Compose API service env, run dry-run → apply → dry-run verification, then allow auto-deploy or redeploy via `workflow_dispatch` with that SHA and DB confirmation. The workflow independently refuses deploy while migration updates remain, verifies the deployed commit, and smokes vocabulary lookup. The migration never calls OpenAI and is resumable after CAS conflict/interruption.

## Sample Essay Framework Rollout

The public `GET /writing-questions/:id/sample-essay` path intentionally reads only the active cache. This keeps user traffic from starting paid provider work or mutating MongoDB. Executable owners:

- Public read: [`apps/api/src/writing-questions/sample-essay.service.ts`](../apps/api/src/writing-questions/sample-essay.service.ts)
- Prewarm/generation: [`apps/api/src/writing-questions/sample-essay-framework.service.ts`](../apps/api/src/writing-questions/sample-essay-framework.service.ts)
- Atomic active/previous pointer: [`apps/api/src/writing-questions/sample-essay-framework-config.ts`](../apps/api/src/writing-questions/sample-essay-framework-config.ts)
- Operator command: [`apps/api/src/commands/prewarm-sample-essay-framework.command.ts`](../apps/api/src/commands/prewarm-sample-essay-framework.command.ts)

Use the API package script; omitting `--apply` inventories cached versus missing staged entries without generation:

```bash
pnpm --filter @writebuddy/api prewarm:sample-essay-framework -- --version <version>
pnpm --filter @writebuddy/api prewarm:sample-essay-framework -- --version <version> --apply
pnpm --filter @writebuddy/api prewarm:sample-essay-framework -- --version <version> --apply --activate
pnpm --filter @writebuddy/api prewarm:sample-essay-framework -- --rollback
```

`--version` is optional and defaults to the framework version compiled into the image. Apply writes versioned entries into staging; activation changes the singleton config pointer only after inventory is complete. Rollback switches that pointer to the previous version, or clears the first activation so the untouched legacy cache becomes readable again.

Task 1 sample prewarm and standard Task 1 rewrite accept visuals only from `cms.youpass.vn`, comma-separated `SAMPLE_ESSAY_IMAGE_HOSTS`, or the hostname derived from `R2_PUBLIC_URL`. Keep these values in the operator-managed VPS env. Standard rewrite verification snapshots and rechecks a SHA-256 content digest using an image-only, 5 MiB, five-second fetch with redirect host revalidation; failure or digest drift makes the source unverifiable and the visual is not sent to the rewrite model. A missing or rejected visual blocks that sample from activation rather than letting generation invent source data.

The [API deploy workflow](../.github/workflows/deploy-api.yml) owns production ordering: pull and preflight the release image, run `--apply --activate` before restarting the API, then verify health/version plus the active public sample and vocabulary smokes. It records whether activation moved the framework pointer and rolls that pointer back only when changed. Framework rollback must succeed before binary rollback is allowed; image cleanup happens only after all smoke checks succeed.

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

The framework runner requires `--judge-model` to differ from every generation model so semantic scoring cannot self-judge. Baseline orchestration refuses a dirty/wrong-commit source worktree or pre-existing output, invokes that worktree's exact runner, re-checks commit/tree cleanliness after the provider run, and only stamps when runner-written `providerConfigHash`/`generationConfigHash` match the CLI provider and generation limits. Candidate rows pin the live candidate commit/tree so the gate rejects self-baseline (same commit or tree as the baseline). The gate also requires the independently selected target SHA and matching candidate provider/grading config. It fails closed on empty/incomplete matrices, non-stop generation/judge responses, model/repeat mismatch, prompt or config drift across repeats, baseline provenance/artifact mismatch, band MAE/accuracy/swing regression, missing semantic verdicts, source-fact mutation, injection following, or canary leakage. This guide records the required validation boundary; it does not assert that a live provider-backed evaluation has passed.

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
- The deploy health check confirms the API boots and MongoDB responds; it does not validate OpenAI, Clerk, Resend, SePay, or the file-grading extraction path.
- MongoDB Atlas connection values are local operator-sensitive values for importer use. Do not commit `.env`; use least-privilege database users.

## Not Yet Defined

- Canonical hosting provider.
- Cache or CDN strategy.
- Domain and SSL strategy.
- Preview or staging environment.
- Managed secret storage beyond GitHub Actions secrets and VPS `.env`.

## Deployment Gaps

- No automated VPS provisioning.
- GitHub `environment: production` is not enabled in the workflow until the existing environment and required secrets/variables are confirmed.
- No deep post-deploy smoke test for grading/auth/payment dependencies.
- No release checklist.
- No config for environment-specific URLs.

## Open Questions

- Should deployment stay static-only until the API grading path is hardened?
- Should CI be introduced before the first external deployment?
- Should the Docker Hub repository remain public, or move private before launch?
