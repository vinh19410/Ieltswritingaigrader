---
phase: 3
title: "VPS Setup"
status: in-progress
effort: "1h"
dependencies: [2]
---

# Phase 3: VPS Setup

> Superseded: do not follow these GHCR setup steps as the canonical deploy path. Use [`Docker Hub VPS Deploy Migration`](../260702-2135-docker-hub-vps-deploy-migration/plan.md) for current VPS registry auth and cutover.

## Overview

One-time setup on the private VPS: install Docker, create app directory, copy the repo template `deploy/vps-docker-compose.yml` to `docker-compose.yml`, create `.env` with production secrets, log in to GHCR if needed, and do a first manual deploy behind Caddy. The API port must stay bound to loopback; public access should go through `80/443`.

## Prerequisites

- VPS running Ubuntu 22.04+ (or any distro with apt)
- SSH access as root or sudo user
- Domain pointed at VPS IP (optional — needed for HTTPS later)

## Implementation Steps

### 1. Install Docker on VPS

```bash
curl -fsSL https://get.docker.com | sh
# Add user to docker group so no sudo needed
usermod -aG docker $USER
```

### 2. Create app directory

```bash
mkdir -p /opt/writebuddy
chmod 700 /opt/writebuddy
cd /opt/writebuddy
```

### 3. Log in to GHCR on VPS

```bash
# Required when the GHCR package is private; package read scope is sufficient.
echo "<GHCR_PAT>" | docker login ghcr.io -u <github-username> --password-stdin
```

Credentials are saved to `~/.docker/config.json` — persists across reboots.

### 4. Create `docker-compose.yml` on VPS

Copy `deploy/vps-docker-compose.yml` from the repo to `/opt/writebuddy/docker-compose.yml`.

```yaml
# /opt/writebuddy/docker-compose.yml
services:
  api:
    image: ${WRITEBUDDY_API_IMAGE:?Set WRITEBUDDY_API_IMAGE=ghcr.io/<owner>/writebuddy-api:latest}
    restart: unless-stopped
    ports:
      - "127.0.0.1:${API_HOST_PORT:-9001}:9001"
    env_file:
      - .env
    depends_on:
      redis:
        condition: service_healthy
      mongodb:
        condition: service_healthy
    healthcheck:
      test: ["CMD-SHELL", "wget -qO- http://localhost:9001/health >/dev/null || exit 1"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 20s

  redis:
    image: redis:7-alpine
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 3s
      retries: 5

  mongodb:
    image: mongo:7
    restart: unless-stopped
    volumes:
      - mongodb_data:/data/db
    healthcheck:
      test: ["CMD", "mongosh", "--quiet", "--eval", "db.adminCommand('ping').ok"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 20s

volumes:
  mongodb_data:
```

### 5. Create `.env` on VPS

```bash
# /opt/writebuddy/.env
WRITEBUDDY_API_IMAGE=ghcr.io/<owner>/writebuddy-api:latest
NODE_ENV=production
PORT=9001
MONGODB_URI=mongodb://mongodb:27017
MONGODB_DB_NAME=writebuddy
REDIS_URL=redis://redis:6379

# Clerk
CLERK_SECRET_KEY=sk_live_...
CLERK_PUBLISHABLE_KEY=pk_live_...

# OpenAI
OPENAI_API_KEY=sk-...

# AWS S3 (if used)
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
AWS_S3_BUCKET=...
AWS_REGION=...

# Resend / notifications
RESEND_API_KEY=re_...
RESEND_FROM_EMAIL=noreply@writebuddy.vn
```

**Never commit this file to git.**
Set `/opt/writebuddy/.env` to mode `600`. During live cutovers, preserve the full existing runtime env set instead of rebuilding from this example list, so optional values such as `REDIS_URL`, `CORS_ORIGIN`, `SENTRY_DSN`, and throttle/quota flags are not lost.

### 6. First manual deploy

```bash
cd /opt/writebuddy
docker compose pull
docker compose up -d
curl http://localhost:9001/health
ss -tulpn | grep ':9001' # expect 127.0.0.1:9001, not 0.0.0.0:9001
docker compose logs -f api  # watch for startup errors
```

### 7. Caddy reverse proxy for HTTPS

Caddy should expose the API over HTTPS while Docker keeps `9001` private to the VPS.

```bash
apt install -y caddy
caddy validate --config /etc/caddy/Caddyfile
systemctl reload caddy
```

Caddyfile:
```caddy
api.writebuddy.io.vn {
    reverse_proxy localhost:9001
}
```

Validate from outside the VPS:

```bash
curl -fsS https://api.writebuddy.io.vn/health
curl --max-time 8 http://116.118.9.81:9001/health # expected to fail externally
```

## SSH Key Setup for GitHub Actions

On VPS, add the public key from the `VPS_SSH_KEY` secret to `~/.ssh/authorized_keys`:

```bash
echo "ssh-rsa AAAA..." >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
```

## Success Criteria

- [x] Repo template exists at `deploy/vps-docker-compose.yml`
- [x] Repo template renders locally with placeholder env values
- [x] Repo template binds API port `9001` to `127.0.0.1` only
- [x] Local temporary compose smoke with API, Redis, MongoDB, and dummy required env returns `/health` with Mongo connected
- [ ] Docker installed and running on VPS
- [ ] `/opt/writebuddy/docker-compose.yml` and `.env` created on VPS
- [ ] `docker compose up -d` starts all 3 services (api, redis, mongodb) on VPS
- [ ] `curl http://localhost:9001/health` returns 200 with `"mongo":"connected"` on VPS
- [ ] `curl http://116.118.9.81:9001/health` fails from outside the VPS
- [ ] GitHub Actions SSH step can connect and run deploy command
- [ ] End-to-end: push to `main` → new image on GHCR → VPS restarts with new image
