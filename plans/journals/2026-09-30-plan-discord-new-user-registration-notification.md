---
title: "Plan: Discord new-user registration notification"
date: 2026-09-30
summary: "Planned Clerk user.created webhook -> Discord notify on the deploy channel; 2-phase plan validated, issue #262"
---

# Plan: Discord new-user registration notification

## What happened
- Ran /ak:plan --github (fast mode) for: push a Discord notification to the deploy channel on every new user registration.
- Scouting found no server-side registration event: users live in Clerk, the API `users` collection is only written on payment activation (subscription.service.ts:53), admin reads users via Clerk API. So the trigger must be a Clerk webhook.
- Reusable evidence: deploy Discord notify = `notify_discord` job in .github/workflows/deploy-api.yml:282-357 (curl POST {content} to DISCORD_WEBHOOK_URL secret); SePay webhook controller as the public-endpoint precedent; registerAs config pattern.
- Plan written to plans/260930-2015-discord-new-user-notification/ (plan.md + 2 phases), validated via `ak plan` (exit 0), set active. GitHub issue #262 created with label `ready to review`. Harness tasks #1/#2 mirror the phases.

## Decision
- New public endpoint POST /clerk-webhook in NotificationModule, Svix signature verified fail-closed (401), only user.created handled (other types 200 no-op to avoid Clerk retries).
- Same channel enforced by value: VPS env DISCORD_WEBHOOK_URL = the GitHub Actions secret URL.
- CLERK_WEBHOOK_SECRET read lazily with empty default (dev/CI still boot; endpoint fails closed) — deliberately different from CLERK_SECRET_KEY's getOrThrow.
- Discord send is fire-and-forget; unset URL = silent skip, mirroring CI behavior.
- Non-goals: other Clerk events, dedupe, retry queue, admin UI.

## Next steps
- Execute with /ak:cook plans/260930-2015-discord-new-user-notification/plan.md (Phase 1 first).
- Implementation step 1 verifies `verifyWebhook` export from @clerk/backend/webhooks (node_modules was scout-blocked during planning); fallback = add `svix` package, pre-approved in plan.
- Phase 2 operator steps run only after Phase 1 deploys to production via main.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
