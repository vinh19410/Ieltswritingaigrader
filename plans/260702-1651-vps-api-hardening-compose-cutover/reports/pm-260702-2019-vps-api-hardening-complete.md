## Plan Complete: VPS API Hardening And Compose Cutover

### Summary

| Item | Result |
| --- | --- |
| Date | 2026-07-02 |
| Status | Completed |
| Backup | `/root/writebuddy-backups/20260702-130618` |
| Old container | `silly_payne`, stopped, retained |
| New service | `/opt/writebuddy` compose `api` |
| Public ingress | Caddy `api.writebuddy.io.vn` -> `localhost:9001` |

### Achievements

- Closed direct public `9001`; external curl to `http://116.118.9.81:9001/health` fails.
- Moved API from manual Docker container restart `no` to compose service restart `unless-stopped`.
- Bound API to `127.0.0.1:9001`; `ss` shows no `0.0.0.0:9001`.
- Preserved runtime env into root-only `/opt/writebuddy/.env`; no secrets printed.
- Updated repo template and deployment docs so future VPS setup keeps loopback-only bind.

### Validation

| Gate | Result |
| --- | --- |
| Public health | Pass: `ok: true`, `mongo: connected` |
| Direct port closure | Pass: external curl status `7` |
| Compose render | Pass: `host_ip: 127.0.0.1` |
| Restart simulation | Pass after short warm-up |
| `pnpm run typecheck` | Pass |
| `pnpm run check` | Pass, 8 Turbo tasks |
| Tester | `DONE_WITH_CONCERNS` |
| Debugger | `DONE_WITH_CONCERNS` |
| Code reviewer | `DONE_WITH_CONCERNS` |

### Risks

- Redis auth mismatch is live and pre-existing; `/health` checks Mongo only, so Redis-backed workflows can degrade while health is green.
- Old `silly_payne` rollback container still exists by design; remove after rollback window/user approval.
- Future operators should avoid starting fresh local Redis/Mongo unless intended; live compose cutover used API-only service.

### Unresolved Questions

None.
