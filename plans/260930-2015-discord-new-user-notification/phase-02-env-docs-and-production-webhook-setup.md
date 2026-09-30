---
title: "Phase 2: Env Docs and Production Webhook Setup"
status: todo
priority: P2
effort: 1.5h
---

# Phase 2: Env Docs and Production Webhook Setup

## Context Links

- Phase 1: [API Implementation and Unit Tests](./phase-01-api-discord-webhook-implementation.md) — must be deployed to production before this phase's operator steps.
- Env example to extend: `apps/api/.env.example` (Clerk keys at `:36-37`)
- Deploy docs: `docs/deployment-guide.md` — GitHub secrets table lists `DISCORD_WEBHOOK_URL` as CI-only at `:74`; VPS runtime env example block at `:101-135` (includes `WEB_APP_ORIGIN` at `:135`); prod API origin `https://api.writebuddy.io.vn` documented at `:7` and `:210`
- VPS runbook: `docs/docker-hub-vps-deploy-runbook.md` — `DISCORD_WEBHOOK_URL` row at `:72`; "Important runtime keys" block at `:113-119`
- VPS compose service name is `api` (`deploy/vps-docker-compose.yml:2`); env lives in the server-side `/opt/writebuddy/.env`, never committed
- CI skip behavior mirrored by the API: `.github/workflows/deploy-api.yml:300-302`

## Overview

Document the two new runtime env keys, then execute the operator runbook: create the Clerk Dashboard webhook, add env values on the VPS, restart the API, and verify end-to-end with a Clerk test event landing in the deploy Discord channel.

## Key Insights

- Production never reads repo `.env` files — the VPS uses a server-side `env_file` at `/opt/writebuddy/.env` (README "Dev Database" section). Only docs and `.env.example` change in the repo; real values go on the VPS by the operator.
- "Same channel as deploy" is enforced by value: `DISCORD_WEBHOOK_URL` on the VPS must be the same incoming-webhook URL stored as the GitHub Actions secret `DISCORD_WEBHOOK_URL`. Discord incoming webhooks are channel-bound, so identical URL = identical channel.
- Ordering matters: set `CLERK_WEBHOOK_SECRET` and restart the API BEFORE sending the first test event; with no secret the endpoint fails closed (401) and Clerk would report a failing endpoint.
- IMAGE PINNING: the deploy pipeline passes `WRITEBUDDY_API_IMAGE` as a per-command env override (`deploy-api.yml:244`) and NEVER persists it to `/opt/writebuddy/.env` (which holds `latest`). A bare `docker compose up -d api` therefore recreates from the stale LOCAL `latest` image (pull policy `missing`) → the new `/clerk-webhook` route 404s, or worse, production downgrades. Always pin the currently-running image when recreating for env changes (step 6).
- The API always passes `signingSecret` to the verifier explicitly. Do NOT rename `CLERK_WEBHOOK_SECRET` to `CLERK_WEBHOOK_SIGNING_SECRET` "to match the SDK": the code passes the value explicitly, and docs must keep the single name consistent everywhere.
- Deploy pipeline: Phase 1 merges into `develop`, then releases to `main` trigger the VPS deploy (`docs/deployment-guide.md:7`). The operator steps below run after that deploy.

## Requirements

- [ ] `apps/api/.env.example` documents `CLERK_WEBHOOK_SECRET` and `DISCORD_WEBHOOK_URL` with comments matching the existing style (what it is, where it comes from, what happens when unset).
- [ ] `docs/deployment-guide.md` and `docs/docker-hub-vps-deploy-runbook.md` list both keys in their runtime-env sections and include the Clerk Dashboard webhook setup steps.
- [ ] Production endpoint live and fail-closed: unsigned POST returns 401.
- [ ] Clerk `user.created` test event produces a message in the deploy Discord channel.
- [ ] No real secret values (`whsec_...`, webhook URLs) appear in any committed file.

## Related Code Files

| Action | Path | Change |
|--------|------|--------|
| modify | `apps/api/.env.example` | Add `CLERK_WEBHOOK_SECRET=` and `DISCORD_WEBHOOK_URL=` near the Clerk block (`:36-37`), commented: secret comes from Clerk Dashboard → Webhooks → Signing Secret; unset = endpoint fails closed 401. Discord URL is the same incoming webhook as the CI deploy secret; unset = sends skipped silently |
| modify | `docs/deployment-guide.md` | (a) Extend the `DISCORD_WEBHOOK_URL` secret row (`:74`) to note it is also the API runtime value for new-user notifications; (b) add both keys to the VPS runtime env example block (`:101-135`); (c) add a short "Clerk webhook (new-user Discord notification)" subsection after the env block with the operator steps below |
| modify | `docs/docker-hub-vps-deploy-runbook.md` | Add both keys to the "Important runtime keys" block (`:113-119`); add the Clerk endpoint creation steps to the runbook; document the env-only recreate pattern (pin the running image via `WRITEBUDDY_API_IMAGE="$(docker inspect -f '{{.Config.Image}}' "$(docker compose ps -q api)")"` before `docker compose up -d api`) so future env-only changes never silently fall back to stale `latest` |

All file edits are documentation only. No source changes in this phase.

## Implementation Steps

1. Update `.env.example` and both docs per the table above (placeholders only, never real values).
2. Confirm Phase 1 is deployed: `curl -fsS https://api.writebuddy.io.vn/health` and `curl -fsS https://api.writebuddy.io.vn/version` return OK after the release deploy.
3. Create the Clerk webhook: Clerk Dashboard → Configure → Webhooks → Add Endpoint → URL `https://api.writebuddy.io.vn/clerk-webhook` → select ONLY the `user.created` event → Create.
4. Copy the endpoint Signing Secret (`whsec_...`) from the new endpoint page.
5. On the VPS, append to `/opt/writebuddy/.env` (keep `chmod 600`):
   - `CLERK_WEBHOOK_SECRET=<whsec value from step 4>`
   - `DISCORD_WEBHOOK_URL=<same incoming-webhook URL as the GitHub Actions secret DISCORD_WEBHOOK_URL>`
6. Apply with the running image pinned (a bare `docker compose up -d api` would fall back to the server `.env`'s stale `latest`): 
   ```bash
   cd /opt/writebuddy
   CUR=$(docker inspect -f '{{.Config.Image}}' "$(docker compose ps -q api)")
   WRITEBUDDY_API_IMAGE="$CUR" docker compose up -d api
   ```
7. Health: `curl -fsS https://api.writebuddy.io.vn/health`.
8. Verify fail-closed: `curl -i -X POST https://api.writebuddy.io.vn/clerk-webhook -H 'Content-Type: application/json' -d '{}'` → expect 401.
9. In Clerk Dashboard, open the endpoint → Send test event → `user.created`. Verify (a) the message appears in the SAME Discord channel that receives deploy notifications, (b) `docker compose logs api --tail 50` shows the send log line.
10. Commit docs with conventional `docs(deploy):` scope on `develop`.

## Todo

- [ ] `.env.example` entries added
- [ ] `docs/deployment-guide.md` updated (secret row, env block, setup subsection)
- [ ] `docs/docker-hub-vps-deploy-runbook.md` updated (runtime keys, setup steps)
- [ ] Phase 1 confirmed deployed (health + version)
- [ ] Clerk endpoint created, `user.created` only
- [ ] VPS env values set, API recreated
- [ ] 401 negative check + test-event positive check passed
- [ ] Docs committed

## Success Criteria

- `grep -n "CLERK_WEBHOOK_SECRET" apps/api/.env.example docs/deployment-guide.md docs/docker-hub-vps-deploy-runbook.md` finds commented/doc entries in all three; same for `DISCORD_WEBHOOK_URL` runtime mentions.
- Unsigned POST to the prod endpoint returns 401 (observable via curl).
- Clerk "Send test event" (`user.created`) yields a `[NEW USER]` message in the deploy Discord channel, confirmed visually by the operator; API log shows the send.
- `git grep -n "whsec_"` over the repo returns nothing (no leaked secrets).

## Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Operator pastes a different Discord webhook URL (wrong channel) | low | medium | Test event (step 9) must be confirmed in the same channel as deploy notifications before calling this done |
| Bare `docker compose up -d api` recreates from stale local `latest` (image downgrade / missing route → 404 not 401) | high | high | Step 6 pins the running image via per-command `WRITEBUDDY_API_IMAGE`; runbook documents the pattern; step 8's expected 401 (not 404) catches the failure |
| Secret set in wrong order (webhook created before API env) | medium | low | Test event simply 401s; re-run after the pinned-image recreate (step 6) — no damage, Clerk retries failing endpoints |
| Docs drift: env tables updated in one doc only | medium | low | Success-criteria grep covers both docs; DRY — runbook links to deployment-guide section rather than duplicating steps where possible |
| VPS `.env` permissions loosened while editing | low | high | Re-check `chmod 600 /opt/writebuddy/.env` after editing; file stays root-owned per deployment-guide ownership model |

## Security Considerations

- The Signing Secret and Discord webhook URL exist only in the VPS `env_file` and (URL only) the GitHub secret. Never commit values; docs use placeholders.
- The Clerk endpoint subscribes to `user.created` only, minimizing PII surface in transit.
- If the channel is ever compromised, rotate by deleting the Discord webhook and the Clerk endpoint, then recreate both — no repo change needed.

## Next Steps

- Rollback (phase): remove the two keys from the VPS `env_file` and recreate with the pinned-image command (step 6) (endpoint then fails closed), delete the Clerk Dashboard endpoint, revert the docs commit. No data cleanup required — nothing is persisted by this feature.
- After stabilization, a future enhancement (out of scope here) could add other Clerk events or a dedicated ops-events module if more notification sources appear.
