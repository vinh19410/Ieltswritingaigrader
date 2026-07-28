# Docs Manager — official ship v0.0.32

Date: 2026-07-28  
Scope: evergreen docs sync for Redis removal + auto-deploy (develop → main)

## Evidence checked

- Version: root/`apps/api`/`apps/web` `package.json` = `0.0.32`
- Redis gone: no `ioredis` in `apps/api/package.json` or `apps/api/src`; process-local `PaymentEventService` + `LeaderboardCacheService`
- Compose: `deploy/vps-docker-compose.yml` and root `docker-compose.yml` = API/Mongo only (no redis service)
- Env examples: no `REDIS_URL` in `.env.example` / `apps/api/.env.example`
- Auto-deploy: `.github/workflows/deploy-api.yml` deploys after `main` publish using `PRODUCTION_MONGODB_DB_NAME`; `pnpm -w run test:deploy-workflow` PASS
- README: no Redis-as-required claim — left unchanged

## Authority surfaces

| Surface | Action |
| --- | --- |
| `docs/deployment-guide.md` | Fixed stale vocab section (“publish but do not restart”); retained v0.0.32 / Redis / auto-deploy wording |
| `docs/system-architecture.md` | Added v0.0.32 overview; retained process-local + auto-deploy deployment bullets |
| `docs/codebase-summary.md` | Snapshot → v0.0.32 (Redis out, auto-deploy) |
| `docs/docker-hub-vps-deploy-runbook.md` | Scope + cutover note: API+Mongo only, `REDIS_URL` not required |
| `docs/project-changelog.md` | New 2026-07-28 / v0.0.32 entry |
| `docs/project-roadmap.md` | Status → v0.0.32; replaced manual-only deploy prose with auto-deploy |
| `docs/project-overview-pdr.md` | Workspace version → 0.0.32 |
| `README.md` | Retained (no Redis required claim) |
| Historical `docs/journals/*` | Retained (stateful; not evergreen authority) |

## Claims (evidence class)

- Redis removed / process-local payment+leaderboard — **current evidence** (source + compose)
- `REDIS_URL` not required — **current evidence** (env examples + deploy docs)
- Auto-deploy when `PRODUCTION_MONGODB_DB_NAME` set — **current evidence** (workflow + validator)
- Version v0.0.32 — **current evidence** (`package.json`)

## Validation

- `pnpm -w run test:deploy-workflow` → PASS
- Grep evergreen `docs/*.md` for stale “publish without restart / never restart” → clean (journals only)

## Docs impact

minor — release/infra truth sync only; no new product feature claims

## Unresolved questions

None
