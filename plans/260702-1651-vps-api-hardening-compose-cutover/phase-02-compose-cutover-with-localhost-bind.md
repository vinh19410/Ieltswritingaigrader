---
phase: 2
title: "Compose Cutover With Localhost Bind"
status: completed
priority: P1
dependencies: [1]
effort: "40m"
---

# Phase 2: Compose Cutover With Localhost Bind

## Overview

Update the repo deployment template/docs so private VPS becomes the safe default, then create `/opt/writebuddy/docker-compose.yml`, start a replacement API service with `restart: unless-stopped`, and bind the API host port to `127.0.0.1` only. Use a temporary localhost port first to validate the new compose service before taking over `9001`.

## Requirements

- Functional: repo template uses localhost-only API exposure, API runs through Docker Compose, and Caddy can still reach it on `localhost:9001`.
- Non-functional: minimal downtime, rollback by starting old container, no DB migration, no secret printing.

## Architecture

Target path:

```text
Cloudflare -> Caddy :443 on VPS -> 127.0.0.1:9001 -> compose api service
```

Compose should initially include only the API service unless current env explicitly depends on local compose Redis/Mongo. The live server currently has only the API container running, so adding fresh MongoDB/Redis containers by default risks switching the app to empty local services.

## Related Code Files

- Modify: `deploy/vps-docker-compose.yml`
- Modify: `docs/deployment-guide.md`
- Modify: `plans/260629-1921-docker-ghcr-vps-deploy/phase-03-vps-setup.md`
- Server create: `/opt/writebuddy/docker-compose.yml`
- Server create/update: `/opt/writebuddy/.env`

## Implementation Steps

1. Update repo deployment artifacts before touching the live VPS:

   ```yaml
   # deploy/vps-docker-compose.yml
   ports:
     - "127.0.0.1:${API_HOST_PORT:-9001}:9001"
   ```

   Also update `docs/deployment-guide.md` and the dependent VPS setup phase so they describe:

   - self-managed private VPS as the active API deployment target
   - API port `9001` bound to loopback only
   - Caddy as the public ingress on `80/443`
   - `/opt/writebuddy/.env` as root-only operator-managed config
   - preserving the full runtime env set during cutover
   - validation that `http://116.118.9.81:9001/health` fails externally

2. Create `/opt/writebuddy`:

   ```bash
   mkdir -p /opt/writebuddy
   chmod 700 /opt/writebuddy
   ```

3. Prepare `/opt/writebuddy/.env` from the full current runtime env or an operator-managed source of truth. Keep file mode `600`. Preserve all existing runtime values, including Mongo/OpenAI/auth/payment/email, `REDIS_URL`, `CORS_ORIGIN`, `SENTRY_DSN`, throttle/quota flags, and future operator-managed values. Do not rebuild from a short curated list. Add or update:

   ```bash
   WRITEBUDDY_API_IMAGE=vinhth102/writebuddy-api:latest
   API_HOST_PORT=19001
   ```

   Use `19001` only for pre-cutover validation.

4. Create temporary live compose file. Use API-only service unless the preserved env explicitly points to local compose Redis/Mongo services:

   ```yaml
   services:
     api:
       image: ${WRITEBUDDY_API_IMAGE:?Set WRITEBUDDY_API_IMAGE}
       restart: unless-stopped
       ports:
         - "127.0.0.1:${API_HOST_PORT:-9001}:9001"
       env_file:
         - .env
       healthcheck:
         test: ["CMD-SHELL", "wget -qO- http://localhost:9001/health >/dev/null || exit 1"]
         interval: 30s
         timeout: 5s
         retries: 3
         start_period: 20s
   ```

5. Start replacement service on temporary host port:

   ```bash
   cd /opt/writebuddy
   docker compose pull api
   docker compose up -d api
   docker compose ps
   curl -fsS http://127.0.0.1:19001/health
   ```

6. Cut over to localhost `9001`. Use the discovered manual container from Phase 1:

   ```bash
   backup_dir="/root/writebuddy-backups/<timestamp-from-phase-1>"
   old_api_container="$(cat "$backup_dir/old-api-container-name.txt")"
   docker stop "$old_api_container"
   sed -i 's/^API_HOST_PORT=.*/API_HOST_PORT=9001/' /opt/writebuddy/.env
   docker compose up -d api
   curl -fsS http://127.0.0.1:9001/health
   curl -fsS https://api.writebuddy.io.vn/health
   ```

7. Keep old container stopped but not removed until Phase 3 passes. Rollback:

   ```bash
   cd /opt/writebuddy
   docker compose down
   docker start "$old_api_container"
   curl -fsS http://127.0.0.1:9001/health
   ```

## Success Criteria

- [x] `deploy/vps-docker-compose.yml` binds API host port to `127.0.0.1`.
- [x] `docs/deployment-guide.md` documents private VPS, loopback API binding, env preservation, and direct-port closure validation.
- [x] The dependent VPS setup phase no longer contains a public `9001` bind example.
- [x] `/opt/writebuddy/docker-compose.yml` exists.
- [x] `/opt/writebuddy/.env` exists with `600` permissions, preserves the full runtime env set, and no secrets are printed to terminal.
- [x] Temporary compose service returns health on `127.0.0.1:19001`.
- [x] Final compose service returns health on `127.0.0.1:9001`.
- [x] `docker inspect` shows restart policy `unless-stopped` for the compose API container.
- [x] Old manual container remains available for rollback until external validation passes.

## Completion Notes

- Final compose container: `writebuddy-api-1`, image `vinhth102/writebuddy-api:latest`.
- Final socket: `127.0.0.1:9001`.
- Old manual container: `silly_payne`, stopped and retained.

## Risk Assessment

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Env mismatch breaks API | High | Use temp port validation before stopping old container. |
| New local Mongo/Redis changes data source | High | Keep API-only compose for first cutover unless current env requires local services. |
| Port conflict on `9001` | Medium | Validate on `19001`, stop old container only at final cutover. |
| GHCR pull not configured | Medium | Keep current Docker Hub image for first cutover; switch later when GHCR auth is verified. |
