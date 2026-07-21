---
phase: 3
title: "Firewall And External Validation"
status: completed
priority: P1
dependencies: [2]
effort: "30m"
---

# Phase 3: Firewall And External Validation

## Overview

Verify that the public API domain still works, direct public access to `9001` is closed, restart behavior survives service restarts, and repo deployment docs/templates cannot reopen the port later. Add firewall/provider rule only as defense in depth after localhost binding is confirmed.

## Requirements

- Functional: `https://api.writebuddy.io.vn/health` stays healthy through Cloudflare/Caddy.
- Security: `116.118.9.81:9001` is not reachable from outside.
- Reliability: API restarts automatically under Docker compose.
- Documentation: repo deploy template and guide match the new private VPS operating model.

## Architecture

Public ingress should be only `80/443` to Caddy. API port `9001` should be a loopback-only hop from Caddy to Docker.

## Related Code Files

- Server read: `/etc/caddy/Caddyfile`
- Server read/modify optional: UFW or provider firewall rules
- Verify: `deploy/vps-docker-compose.yml`
- Verify: `docs/deployment-guide.md`
- Verify: `plans/260629-1921-docker-ghcr-vps-deploy/phase-03-vps-setup.md`

## Implementation Steps

1. Validate local and public health:

   ```bash
   curl -fsS http://127.0.0.1:9001/health
   curl -fsS https://api.writebuddy.io.vn/health
   caddy validate --config /etc/caddy/Caddyfile
   systemctl is-active caddy
   ```

2. Validate socket exposure on VPS:

   ```bash
   ss -tulpn | grep ':9001'
   docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
   docker inspect --format '{{.HostConfig.RestartPolicy.Name}}' "$(docker compose -f /opt/writebuddy/docker-compose.yml ps -q api)"
   ```

   Expected: `127.0.0.1:9001`, not `0.0.0.0:9001`.

3. Validate repo deploy artifacts:

   ```bash
   grep -F '127.0.0.1:${API_HOST_PORT:-9001}:9001' deploy/vps-docker-compose.yml
   grep -n '127.0.0.1' docs/deployment-guide.md
   grep -n '116.118.9.81:9001' docs/deployment-guide.md
   ```

   Expected: the repo template binds loopback only, and docs include the external direct-port failure check.

4. Validate from local workstation:

   ```bash
   curl -fsS https://api.writebuddy.io.vn/health
   curl --max-time 8 http://116.118.9.81:9001/health
   ```

   Expected: domain succeeds, direct IP port fails.

5. Optional defense in depth:

   ```bash
   ufw allow 22/tcp
   ufw allow 80/tcp
   ufw allow 443/tcp
   ufw deny 9001/tcp
   ufw enable
   ufw status verbose
   ```

   Only enable UFW after confirming SSH access rules. Prefer provider firewall if the VPS host has one already.

6. Restart simulation:

   ```bash
   cd /opt/writebuddy
   docker compose restart api
   docker compose ps
   curl -fsS http://127.0.0.1:9001/health
   curl -fsS https://api.writebuddy.io.vn/health
   ```

7. After 24h stable or user approval, remove old manual container:

   ```bash
   backup_dir="/root/writebuddy-backups/<timestamp-from-phase-1>"
   old_api_container="$(cat "$backup_dir/old-api-container-name.txt")"
   docker rm "$old_api_container"
   ```

## Success Criteria

- [x] `https://api.writebuddy.io.vn/health` returns `200`.
- [x] `http://116.118.9.81:9001/health` is unreachable externally.
- [x] `ss -tulpn` shows `9001` bound to loopback only.
- [x] Compose API restart policy is `unless-stopped`.
- [x] `docker compose restart api` recovers without manual intervention.
- [x] Repo template/docs validation commands pass.
- [x] Old manual container remains stopped; removal deferred until rollback window ends.

## Completion Notes

- Direct-port external check failed as expected with curl status `7`.
- Docker service restart simulation passed; health recovered after short startup warm-up.
- UFW/provider firewall was not enabled; loopback bind closed public `9001` and avoids SSH lockout risk.
- Separate pre-existing Redis `WRONGPASS` logs found; not caused by cutover, needs its own fix.

## Risk Assessment

| Risk | Impact | Mitigation |
| --- | --- | --- |
| UFW locks out SSH | Critical | Allow `22/tcp` before enabling; keep an active SSH session during change. |
| Cloudflare masks origin failure | Medium | Test origin directly with `--resolve api.writebuddy.io.vn:443:116.118.9.81`. |
| Removing old container too soon removes rollback | Medium | Keep stopped container until post-cutover stability confirmed. |
