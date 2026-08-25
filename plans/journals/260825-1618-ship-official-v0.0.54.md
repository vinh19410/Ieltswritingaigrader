---
title: Ship develop → main — v0.0.54
date: 2026-08-25
summary: "Promote develop → main v0.0.54: post-grade rewrite → DeepSeek learning runtime (#241), feedback context admin trace (#239), grading & rewrite wait UX overhaul (#243), free-for-all quota removal on grading + post-grade rewrite, and a grading-overlay backdrop-blur polish. Validation: apps/web 251/251 unit + typecheck clean, deploy-workflow safety contract passed. Web + api scope; no cache-version bump; new WaitEvent collection auto-provisioned by ensure-indexes on API boot."
---

# Ship: develop → main — v0.0.54

**Date**: 2026-08-25 16:18
**Severity**: Medium
**Component**: release promotion (develop → main); apps/api grading + rewrite + throttle + telemetry; apps/web feedback FAB, admin inbox, grading progress UI
**Status**: In progress (release commit + PR pending at journal time)

---

## What Ships

Develop window since v0.0.52 (`9bd42ff`) — 5 non-doc / non-plan commits + 3 doc/plan commits:

- `457cc5d` feat(grading): post-grade text rewrite routed via `LEARNING_CONTENT_*` (DeepSeek Flash by default) through shared learning completion adapter. Task 1 `verified_visual` keeps OpenAI vision via `resolveVisionRuntime`; text vs vision dispatched by `imageUrl` presence.
- `b985fbf` feat(feedback): FAB collects optional screen enum + opaque `submissionId`/`questionId`; admin inbox renders context chips + submission deep-link. No essay/prompt persisted.
- `455c86b` feat(grading): wait UX — phased overlay + results skeleton, rewrite progress panel, parallel full-test Task 1/2, `WaitEvent` telemetry baseline + throttle guard.
- `1537194` fix(grading): drop shared 3/day quota bucket from post-grade rewrite endpoint.
- `32f801a` refactor(grading): remove `TierAwareQuotaGuard` from grading controller + throttle module.
- `7730870` feat(grading): add `backdrop-blur-sm` to grading-in-progress overlay (this ship’s only new commit).
- Plus 3 supporting docs/plans/reports (`eb9adb4`, `cefacb4`, `1afc315`).

Workspace version: **0.0.53 → 0.0.54** (patch).

## Validation

- `pnpm --filter @writebuddy/web test`: 251/251 pass (73 suites, ~2.85s).
- `pnpm --filter @writebuddy/web typecheck`: clean.
- `pnpm run test:deploy-workflow`: deploy workflow safety contract passed.
- Reviewer report: not authored for this ship — the constituent PRs (#241, #239, #243) each carried their own review before landing on develop; the incremental commit on develop (`7730870`) is a 4-line CSS + test class addition covered by the existing overlay classes test.

## Deploy Notes

- No cache-version bump.
- No DB migration script — `WaitEvent` collection + indexes are provisioned on API boot by `ensure-indexes.service.ts`.
- `LEARNING_CONTENT_MODEL` on the VPS should already be pinned (introduced in v0.0.48, reaffirmed in v0.0.50); no change required here.
- Free-for-all grading + rewrite: `TierAwareQuotaGuard` is off; `AuthGuard` remains the only guard on `POST /grading` and `POST /grading/:id/rewrite`. Monitor request volume post-deploy in case unauthenticated traffic spikes reveal a rate-limit gap that used to be masked by the tier guard.

## Open Questions

- None at ship time. Wait-telemetry baseline is only collecting data this window; the token-trim decision (`plans/260824-1213-grading-rewrite-wait-ux/phase-04`) stays gated on the collected samples.
