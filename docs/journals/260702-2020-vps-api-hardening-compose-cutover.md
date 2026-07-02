---
date: 2026-07-02 20:20
type: journal
topic: vps-api-hardening-compose-cutover
---

# VPS API Hardening and Compose Cutover

## What Happened

Completed the live VPS API hardening and moved the service from the old manual container `silly_payne` to the compose-managed service at `/opt/writebuddy api`. The old container still uses `vinhth102/writebuddy-api:latest`, was stopped, and was retained for rollback. The new service also uses `vinhth102/writebuddy-api:latest`, restarts with `unless-stopped`, and is bound to `127.0.0.1:9001` instead of `0.0.0.0:9001`. Public ingress now goes through Caddy at `api.writebuddy.io.vn -> localhost:9001`.

Validation passed after cutover: public health checks worked, direct external `http://116.118.9.81:9001/health` failed as expected, and a Docker service restart simulation came back healthy after a short warm-up. Local repo updates landed in `deploy/vps-docker-compose.yml`, `docs/deployment-guide.md`, `plans/260629-1921-docker-ghcr-vps-deploy/phase-03-vps-setup.md`, and the hardening plan sync-back report. `pnpm run typecheck`, `pnpm run check`, and compose render with `host_ip=127.0.0.1` all passed.

## The Brutal Truth

This was overdue hardening. Keeping the API publicly reachable on a bare host port was sloppy, and it made rollback easier than containment. The annoying part is that the cutover only looked clean because we spent the time cleaning up a deployment path that should have been bounded earlier.

## Technical Details

- Backup captured at `/root/writebuddy-backups/20260702-130618`.
- Public bind moved from `0.0.0.0:9001` to loopback-only `127.0.0.1:9001`.
- Caddy became the only public ingress for the API.
- Old manual container was kept stopped for rollback.
- Separate pre-existing Redis `WRONGPASS` errors were visible in both old and new logs. That is not caused by the cutover.
- `/health` only checks Mongo, so Redis-backed flows can degrade while health still looks green.

## What We Tried

- Verified the compose render used loopback binding.
- Restarted the Docker service to simulate a host reboot.
- Checked public health through Caddy after cutover.
- Confirmed direct external access to port `9001` no longer worked.

## Root Cause Analysis

The real mistake was treating the VPS API like a quick manual container instead of a bounded production service. We shipped with a public host bind, then had to harden ingress, persistence, and restart behavior later. The green health check also gave false confidence because it does not cover Redis.

## Lessons Learned

- Public services need loopback binds behind a proxy from day one.
- A single `/health` endpoint is not enough if it skips a real dependency.
- Rollback containers are useful, but they should be temporary, not the operating model.

## Next Steps

- Fix the Redis auth issue and extend health coverage so failures are not hidden behind Mongo-only checks.
- Keep monitoring the new compose service during the rollback window.
- Owner: ops/dev on the VPS hardening path, immediately after cutover.

## Unresolved Questions

None.
