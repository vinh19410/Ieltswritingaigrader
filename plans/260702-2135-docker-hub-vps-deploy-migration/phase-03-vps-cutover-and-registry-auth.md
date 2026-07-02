---
phase: 3
title: "VPS Cutover And Registry Auth"
status: operator-pending
priority: P1
effort: "45m"
dependencies: [2]
---

# Phase 3: VPS Cutover And Registry Auth

## Overview

Update the VPS from GHCR image references to Docker Hub image references, authenticate Docker on the VPS when needed, and restart only the API service through existing Compose.

## Context Links

- Compose template: [VPS Docker Compose](../../deploy/vps-docker-compose.yml)
- Deployment guide: [Deployment Guide](../../docs/deployment-guide.md)
- Docker token docs: https://docs.docker.com/security/access-tokens/
- Docker Hub pull limits: https://docs.docker.com/docker-hub/usage/pulls/

## Requirements

- Functional: `/opt/writebuddy/.env` sets `WRITEBUDDY_API_IMAGE` to Docker Hub image.
- Functional: VPS can pull the Docker Hub image before `docker compose up`.
- Functional: API restarts under existing compose service and Caddy route stays unchanged.
- Non-functional: do not print full `.env`; do not alter app runtime secrets.
- Non-functional: keep direct public `9001` closed.

## Architecture

VPS runtime after cutover:

```text
/opt/writebuddy/.env
  WRITEBUDDY_API_IMAGE=vinhth102/writebuddy-api:latest
        |
docker compose service api
        |
127.0.0.1:9001
        |
Caddy -> https://api.writebuddy.io.vn
```

Rollback path:

```bash
cd /opt/writebuddy
cp .env .env.before-dockerhub-$(date +%Y%m%d%H%M%S)
# set WRITEBUDDY_API_IMAGE to prior known-good SHA or old registry image
docker compose pull api
docker compose up -d api
curl -fsS http://localhost:9001/health
```

## Related Code Files

- No repo code change required during VPS operation if Phase 2 docs are complete.
- Operator file, not committed: `/opt/writebuddy/.env`
- Operator Docker auth file, not committed: `~/.docker/config.json`

## Implementation Steps

1. Confirm Docker Hub image exists:
   ```bash
   docker manifest inspect vinhth102/writebuddy-api:latest
   ```
2. If Docker Hub repo is private, or to reduce rate-limit risk, login on VPS:
   ```bash
   echo "<DOCKERHUB_READ_TOKEN>" | docker login -u vinhth102 --password-stdin
   ```
3. Back up current VPS env without printing secrets:
   ```bash
   cd /opt/writebuddy
   cp .env ".env.before-dockerhub-$(date +%Y%m%d%H%M%S)"
   chmod 600 .env .env.before-dockerhub-*
   ```
4. Update only `WRITEBUDDY_API_IMAGE`:
   ```bash
   WRITEBUDDY_API_IMAGE=vinhth102/writebuddy-api:latest
   ```
5. Pull and restart API:
   ```bash
   docker compose pull api
   docker compose up -d api
   ```
6. Confirm container image and bind:
   ```bash
   docker compose ps api
   ss -tulpn | grep ':9001'
   ```
7. Run local health:
   ```bash
   curl -fsS http://localhost:9001/health
   ```
8. Keep old stopped manual container untouched unless user approves cleanup.

## Success Criteria

- [ ] VPS Docker can pull `vinhth102/writebuddy-api:latest`.
- [ ] `/opt/writebuddy/.env` contains Docker Hub image value and preserves other runtime keys.
- [ ] API compose service runs the Docker Hub image.
- [ ] `ss` shows API bound to `127.0.0.1:9001`, not `0.0.0.0:9001`.
- [ ] Local VPS `/health` returns healthy Mongo status.
- [ ] Rollback env backup exists with mode `600`.

## Risk Assessment

- Risk: Docker Hub pull blocked by auth/rate limit. Mitigation: login on VPS and verify `docker pull` before compose restart.
- Risk: editing `.env` drops runtime keys. Mitigation: update only one key; preserve full existing file.
- Risk: compose pulls `latest` but cache keeps old image. Mitigation: compare image digest or use SHA tag for final cutover.
- Risk: shell history stores token. Mitigation: pipe token through stdin and avoid echoing real values in reports.
