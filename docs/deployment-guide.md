# Deployment Guide

Last updated: 2026-07-23

## Current Reality

The repo builds through Turborepo. The web app remains a static Vite bundle. The active API deployment target is a self-managed private VPS at `116.118.9.81`, with Caddy serving `api.writebuddy.io.vn` and proxying to a compose-managed API container under `/opt/writebuddy`. Compose keeps `vinhth102/writebuddy-api:latest` as its default repository/tag, while manual releases override it with an approved immutable SHA; the container uses `restart: unless-stopped` and a `127.0.0.1:9001` bind only. The old manual container is still retained for rollback until the cleanup window closes. MongoDB, Redis, OpenAI, Clerk, SePay, and Resend env values are needed for full runtime behavior. Public question reads expose only `published` records. File grading also needs the OpenAI runtime plus multipart memory-upload limits; `/health` does not validate the upload/extraction path.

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
- `.github/workflows/deploy-api.yml` installs with the frozen lockfile, runs `pnpm run test:ci`, builds `apps/api/Dockerfile` for `linux/amd64`, and publishes `latest` plus immutable SHA tags on pushes to `main`. Production restart is a separate manual dispatch that requires the SHA and DB confirmation, verifies the migration dry-run is clean, deploys the exact image with rollback protection, checks `/health` and `/version`, and smokes vocabulary lookup.
- `deploy/vps-docker-compose.yml` is the VPS compose template for API, Redis, and MongoDB, with Redis/Mongo healthchecks before API startup and API port `9001` bound to `127.0.0.1` only.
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

Pushes to `main` publish an API image through `.github/workflows/deploy-api.yml`:

```text
main push
  -> pnpm install --frozen-lockfile
  -> pnpm run test:ci
  -> Docker build from repo root
  -> vinhth102/writebuddy-api:latest and vinhth102/writebuddy-api:<github-sha>
  -> stop before any VPS restart
```

After the one-time vocabulary migration is complete, run the same workflow manually with `release_sha=<full main SHA>` and `confirm_database=<exact Compose MONGODB_DB_NAME>`. The manual path pulls that SHA, verifies the cache dry-run is clean, deploys with a rollback tag, then checks health, version, and vocabulary lookup.

Required GitHub Actions variable:

| Variable | Purpose |
| --- | --- |
| `DOCKERHUB_USERNAME` | Docker Hub namespace, currently `vinhth102` |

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
REDIS_URL=redis://redis:6379
OPENAI_API_KEY=...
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
```

During live cutovers, preserve the full existing runtime env set rather than rebuilding from a short list. This avoids silently dropping values such as `REDIS_URL`, `CORS_ORIGIN`, `SENTRY_DSN`, throttle/quota flags, payment/email keys, or future operator-managed config.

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

The vocabulary API now expects `phonetic` and canonical `/.../` values. Pushes to `main` publish images but do not restart production. Before manually deploying this strict API, follow the [one-time vocabulary cache migration procedure](./docker-hub-vps-deploy-runbook.md#one-time-vocabulary-cache-migration): stop/verify writers, stop the API, snapshot `vocabulary_cache`, pull the exact SHA image, derive and confirm the DB name from the Compose API service env, run dry-run → apply → dry-run verification, then dispatch the deploy workflow with that SHA and DB confirmation. The workflow independently refuses deploy while migration updates remain, verifies the deployed commit, and smokes vocabulary lookup. The migration never calls OpenAI and is resumable after CAS conflict/interruption.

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
- The deploy health check confirms the API boots and MongoDB responds; it does not validate OpenAI, Clerk, Redis, Resend, SePay, or the file-grading extraction path.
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
