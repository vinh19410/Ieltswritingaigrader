---
date: "2026-07-22 21:33"
session: "official develop to main ship"
status: "pre-ship"
---

# Release v0.0.26 - Phonetic Standardization Pre-Ship

## Context

Official develop-to-main promotion for issue #63. `develop` includes the issue merge (`2c5383d`) and already absorbed `origin/main` at `2556ff7`. This entry records the release candidate state; it does not claim production rollout is done.

## What Happened

1. The `phonetic` contract replacement landed across vocabulary, grading rewrite, cache migration, and the advisory disclaimer. `ipa` is no longer the active public shape.
2. The vocabulary cache migration path stays safe by default: dry-run first, CAS updates per document, and a compiled smoke artifact exists for the migration script.
3. The branch was merged against `origin/main` cleanly before promotion, so the release candidate is not carrying stale main-line drift.
4. Beta verification cleared the initial gate: `306/306` tests passed, build/typecheck passed `8/8`, and the compiled migration artifact smoke check passed.
5. Pre-landing review caught unsafe rollout sequencing before commit/push. The workflow was changed so `main` only publishes images; production deploy is manual, immutable-SHA based, and refuses cache state that still needs migration.

## The Brutal Truth

The initial release path would have reported green health while serving 500s for legacy vocabulary rows. Tests did not catch it because the defect lived in ordering between CI, production data, and deployment. The fix makes that dependency executable: publication is harmless, deployment is explicit, and the exact release image must prove the database is canonical before restart.

## Technical Details

- Tests: `310/310` on the official candidate (the earlier beta snapshot was `306/306`)
- Build/typecheck: `8/8`
- Artifact smoke: `node apps/api/dist/scripts/migrate-vocabulary-cache-phonetic.js --help` passed
- Workflow safety: `actionlint` and the deploy workflow contract validator passed
- Production migration: not auto-run
- Rollout mode: `main` publish plus manual SHA deploy
- Deploy gates: Compose DB cross-check, zero-update migration dry-run, rollback image, health/version/vocabulary smoke

## Next Steps

- Ship the official PR; the `main` push publishes the immutable image only.
- During the approved maintenance window, migrate with that SHA image and manually dispatch deploy with the same SHA and DB confirmation.
- Run the authenticated rewrite replay smoke before reopening traffic.

## Unresolved Questions

None.
