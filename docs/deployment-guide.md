# Deployment Guide

Last updated: 2026-07-01

## Current Reality

The repo builds through Turborepo. The web app remains a static Vite bundle. The API now has a Docker image path for GHCR and a GitHub Actions workflow that deploys the API service to a VPS over SSH. The API is still not production-hardened; MongoDB, Redis, OpenAI, Clerk, SePay, and Resend env values are needed for full runtime behavior. Public question reads expose only `published` records. File grading also needs the OpenAI runtime plus multipart memory-upload limits; `/health` does not validate the upload/extraction path.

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
- `.github/workflows/deploy-api.yml` builds `apps/api/Dockerfile` for `linux/amd64` and `linux/arm64`, pushes `ghcr.io/<owner>/writebuddy-api`, restarts the VPS `api` service, and checks `/health`.
- `deploy/vps-docker-compose.yml` is the VPS compose template for API, Redis, and MongoDB, with Redis/Mongo healthchecks before API startup.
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

## API GHCR To VPS Deployment Path

Pushes to `main` trigger `.github/workflows/deploy-api.yml`:

```text
main push
  -> Docker build from repo root
  -> ghcr.io/<owner>/writebuddy-api:latest
  -> SSH to VPS
  -> docker compose pull api && docker compose up -d api
  -> poll http://localhost:9001/health
```

Required GitHub Actions secrets:

| Secret | Purpose |
| --- | --- |
| `VPS_HOST` | VPS IP or DNS name |
| `VPS_USER` | SSH user that can run Docker commands |
| `VPS_SSH_KEY` | Private SSH key for that user |

The workflow uses `GITHUB_TOKEN` for GHCR push, with repository `packages: write` permission declared in the workflow.

One-time VPS setup:

```bash
curl -fsSL https://get.docker.com | sh
mkdir -p /opt/writebuddy
cd /opt/writebuddy
```

Copy `deploy/vps-docker-compose.yml` to `/opt/writebuddy/docker-compose.yml`, then create `/opt/writebuddy/.env` with production values:

```bash
WRITEBUDDY_API_IMAGE=ghcr.io/<owner>/writebuddy-api:latest
NODE_ENV=production
PORT=9001
MONGODB_URI=mongodb://mongodb:27017
MONGODB_DB_NAME=writebuddy
REDIS_URL=redis://redis:6379
OPENAI_API_KEY=...
CLERK_SECRET_KEY=...
CLERK_PUBLISHABLE_KEY=...
SEPAY_BANK_CODE=...
SEPAY_ACCOUNT_NUMBER=...
SEPAY_API_TOKEN=...
SEPAY_WEBHOOK_KEY=...
RESEND_API_KEY=...
RESEND_FROM_EMAIL=noreply@writebuddy.vn
```

For private GHCR packages, log in on the VPS once with a GitHub PAT that can read packages:

```bash
echo "<GHCR_PAT>" | docker login ghcr.io -u <github-username> --password-stdin
```

First deploy smoke test:

```bash
docker compose pull
docker compose up -d
curl http://localhost:9001/health
```

For file grading, run a separate multipart request against `POST /grading/from-file`; `/health` only confirms the server boots and MongoDB responds.

## Reverse Proxy Setup (Caddy)

Caddy routes subdomains to internal ports and handles SSL automatically via Let's Encrypt.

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
- The current API can run as a Docker container, but production runtime values and package pull access must be configured on the VPS.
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
- No deep post-deploy smoke test for grading/auth/payment dependencies.
- No release checklist.
- No config for environment-specific URLs.

## Open Questions

- Which deployment target should become the default when the app is ready to ship?
- Should deployment stay static-only until the API grading path is hardened?
- Should CI be introduced before the first external deployment?
