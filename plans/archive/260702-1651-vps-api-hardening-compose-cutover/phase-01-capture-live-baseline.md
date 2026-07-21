---
phase: 1
title: "Capture Live Baseline"
status: completed
priority: P1
dependencies: []
effort: "20m"
---

# Phase 1: Capture Live Baseline

## Overview

Capture the current live deployment state, discover the current manual API container, and create rollback handles before changing Docker networking. This phase must not print secrets or remove the current container.

## Requirements

- Functional: identify current API container dynamically, image, port bindings, Caddy state, health status, and rollback command.
- Non-functional: avoid downtime, avoid secret disclosure, avoid destructive Docker cleanup.

## Architecture

Current path:

```text
Cloudflare -> Caddy :443 on VPS -> localhost:9001 -> manual Docker container
```

The phase records the state needed to return to this path if compose cutover fails.

## Related Code Files

- Read: `docs/deployment-guide.md`
- Read: `deploy/vps-docker-compose.yml`
- Server read: `/etc/caddy/Caddyfile`
- Server create: `/root/writebuddy-backups/<timestamp>/`

## Implementation Steps

1. Create a root-only backup directory on VPS:

   ```bash
   backup_dir="/root/writebuddy-backups/$(date +%Y%m%d-%H%M%S)"
   mkdir -p "$backup_dir"
   chmod 700 "$backup_dir"
   ```

2. Discover and record the current manual API container. Prefer the container publishing `9001`; fall back to the known live image:

   ```bash
   old_api_container="$(
     docker ps --format '{{.Names}}\t{{.Image}}\t{{.Ports}}' \
       | awk -F '\t' '$3 ~ /0\.0\.0\.0:9001|:::9001|9001->9001/ { print $1; exit }'
   )"

   if [ -z "$old_api_container" ]; then
     old_api_container="$(
       docker ps --format '{{.Names}}\t{{.Image}}' \
         | awk -F '\t' '$2 == "vinhth102/writebuddy-api:latest" { print $1; exit }'
     )"
   fi

   test -n "$old_api_container"
   printf '%s\n' "$old_api_container" > "$backup_dir/old-api-container-name.txt"
   chmod 600 "$backup_dir/old-api-container-name.txt"
   ```

3. Capture non-secret service state:

   ```bash
   docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}' > "$backup_dir/docker-ps.txt"
   docker inspect --format 'name={{.Name}} image={{.Config.Image}} restart={{.HostConfig.RestartPolicy.Name}} ports={{json .NetworkSettings.Ports}}' "$old_api_container" > "$backup_dir/api-container-summary.txt"
   ss -tulpn > "$backup_dir/ss-tulpn.txt"
   systemctl is-active caddy > "$backup_dir/caddy-active.txt"
   caddy validate --config /etc/caddy/Caddyfile > "$backup_dir/caddy-validate.txt" 2>&1
   ```

4. Capture health checks:

   ```bash
   curl -fsS http://127.0.0.1:9001/health > "$backup_dir/local-health.json"
   curl -fsS https://api.writebuddy.io.vn/health > "$backup_dir/public-health.json"
   ```

5. Capture container env for migration, and keep it root-only. Do not print it:

   ```bash
   docker inspect "$old_api_container" --format '{{range .Config.Env}}{{println .}}{{end}}' > "$backup_dir/api-env.raw"
   chmod 600 "$backup_dir/api-env.raw"
   ```

6. Write rollback note with the discovered container name:

   ```bash
   printf '%s\n' \
     'Rollback: docker compose -f /opt/writebuddy/docker-compose.yml down || true' \
     "Rollback: docker start $old_api_container" \
     'Rollback validate: curl -fsS http://127.0.0.1:9001/health' \
     > "$backup_dir/rollback.txt"
   ```

## Success Criteria

- [x] Backup directory exists with Docker/Caddy/health snapshots.
- [x] `old-api-container-name.txt` records the discovered manual API container name.
- [x] Current API health is `ok: true` and `mongo: connected`.
- [x] Current container is not removed.
- [x] Any captured env file is stored root-only and not copied into repo, chat, logs, or plan files.

## Completion Notes

- Backup directory: `/root/writebuddy-backups/20260702-130618`.
- Discovered manual API container: `silly_payne`.
- Captured env file stayed root-only with mode `600`; secret values were not printed or copied.

## Risk Assessment

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Accidentally exposes secrets from Docker env | High | Redirect to root-only file; never print file contents. |
| Baseline points at wrong container | High | Verify container publishing `9001` and `/health` before cutover. |
| Caddy config already drifted | Medium | Validate Caddy before Docker change. |
