---
phase: 3
title: "VPS Setup"
status: pending
effort: "1h"
dependencies: [2]
---

# Phase 3: VPS Setup

## Overview

One-time setup on the VPS: install Docker, create app directory, write `docker-compose.yml` referencing the GHCR image, create `.env` with production secrets, and do a first manual deploy to verify end-to-end.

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
cd /opt/writebuddy
```

### 3. Log in to Docker Hub on VPS

```bash
# Use Docker Hub Access Token (read-only is sufficient for pull)
echo "<DOCKERHUB_TOKEN>" | docker login -u <dockerhub-username> --password-stdin
```

Credentials are saved to `~/.docker/config.json` — persists across reboots.

### 4. Create `docker-compose.yml` on VPS

```yaml
# /opt/writebuddy/docker-compose.yml
services:
  api:
    image: <dockerhub-username>/writebuddy-api:latest
    restart: unless-stopped
    ports:
      - "9001:9001"
    env_file: .env
    depends_on:
      - redis
      - mongodb
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:9001/health"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 15s

  redis:
    image: redis:7-alpine
    restart: unless-stopped

  mongodb:
    image: mongo:7
    restart: unless-stopped
    volumes:
      - mongodb_data:/data/db

volumes:
  mongodb_data:
```

### 5. Create `.env` on VPS

```bash
# /opt/writebuddy/.env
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
```

**Never commit this file to git.**

### 6. First manual deploy

```bash
cd /opt/writebuddy
docker compose pull
docker compose up -d
docker compose logs -f api  # watch for startup errors
```

### 7. (Optional) Nginx reverse proxy for HTTPS

If you want `api.yourdomain.com` instead of `:9001`:

```bash
apt install -y nginx certbot python3-certbot-nginx
# Create /etc/nginx/sites-available/writebuddy-api
# Then: certbot --nginx -d api.yourdomain.com
```

Nginx config:
```nginx
server {
    server_name api.yourdomain.com;
    location / {
        proxy_pass http://localhost:9001;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

## SSH Key Setup for GitHub Actions

On VPS, add the public key from the `VPS_SSH_KEY` secret to `~/.ssh/authorized_keys`:

```bash
echo "ssh-rsa AAAA..." >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
```

## Success Criteria

- [ ] Docker installed and running on VPS
- [ ] `/opt/writebuddy/docker-compose.yml` and `.env` created
- [ ] `docker compose up -d` starts all 3 services (api, redis, mongodb)
- [ ] `curl http://localhost:9001/health` returns 200
- [ ] GitHub Actions SSH step can connect and run deploy command
- [ ] End-to-end: push to `main` → new image on GHCR → VPS restarts with new image
