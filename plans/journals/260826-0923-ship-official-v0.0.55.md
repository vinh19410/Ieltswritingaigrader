---
title: Ship develop → main — v0.0.55
date: 2026-08-26
summary: "Promote develop → main v0.0.55: single-feature window — admin feedback detail dialog + processed-status toggle (#245, PR #246 at 1c9d2bf). 18 files, +1203/-55 vs main. History-only main→develop merge (f8b4a17) after 4-file squash-duplicate conflict resolved as ours (0-line tree diff). Validation: 1480/1480 fresh-run, typecheck 5/5 clean, review 0 critical / 3 informational. No DB migration, no cache-version bump."
---

# Ship: develop → main — v0.0.55

**Date**: 2026-08-26 09:23
**Severity**: Low
**Component**: release promotion (develop → main); apps/api admin feedback status endpoint; apps/web `/admin/feedback` inbox
**Status**: In progress (develop → main promotion at journal time)

---

## What Ships

Develop window since v0.0.54 — exactly one feature, which made scope review refreshingly short:

- **Admin feedback detail dialog + processed-status toggle** (issue #245, PR #246, merged into develop at `1c9d2bf`).
- `/admin/feedback` inbox gains a detail dialog (`admin-feedback-detail-dialog.tsx`), a dedicated row component (`admin-feedback-inbox-row.tsx`), and status filter tabs (All / Pending / Processed).
- Status toggle pending↔processed via `PATCH /admin/feedback/:id/status` behind AuthGuard + AdminGuard; zod enum validation; atomic `findOneAndUpdate`.
- Pending filter swallows legacy docs with missing/null `status` — otherwise every pre-deploy feedback would vanish from the inbox on deploy day.
- `AdminFeedbackItem` contract extended with `status` + `processedAt`; shared `feedback-status.ts` helper + tests; behavioral guard-wiring test via `reflect-metadata`.

Footprint vs main: 18 files, +1203/−55.

Workspace version: **0.0.54 → 0.0.55** (root `package.json`); changelog entry in `docs/project-changelog.md` dated 2026-08-26.

## The Annoying Part: main → develop Sync

Merging `origin/main` into develop conflicted in 4 files — `feedback.service.ts`, `admin-feedback-inbox.tsx`, `docs/system-architecture.md`, `feedback-contracts.test.ts` — not from real divergence, but because main carries the squash commit `e8c98b9` (PR #244, v0.0.54) whose content develop already holds in unsquashed form. Git sees two histories for identical text.

Resolution: verified ours = theirs + PR #246 additions, then kept develop's side for all four files. Proof it was the right call: the merge result tree is identical to develop pre-merge (0-line diff). Merge `f8b4a17` synced history only and changed nothing. The lesson worth keeping: with squash-merges-to-main, every promotion can present this conflict toll — a 4-file conflict with zero actual divergence is a known artifact, not an emergency. Verify with a tree diff before "resolving" anything.

## Validation

- `pnpm test` fresh run: **1480/1480** pass (api 1098, web 254, contracts 128); the 38 delta tests passed deterministically across two consecutive runs.
- Typecheck: 5/5 tasks, 0 errors.
- Pre-landing review: **0 critical / 3 informational** — redundant `$exists` clause in the Mongo filter alongside `{status: null}`; page clamp missing the `totalPages === 0` branch; no component test for toggle direction. All three accepted for ship and recorded in the PR, not silently dropped.

## Deploy Notes

- No DB migration — feedback docs gain `status`/`processedAt` on write; legacy docs read as pending through the filter `$or`.
- No cache-version bump.

## Open Questions

- Browser smoke of dialog → toggle → filter on legacy (status-less) feedback remains deferred to beta deploy, as noted in the feature journal (`plans/journals/2026-08-25-ship-admin-feedback-detail-status-toggle.md`).
