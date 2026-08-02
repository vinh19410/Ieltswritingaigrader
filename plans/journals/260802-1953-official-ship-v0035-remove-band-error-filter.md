# Official Ship: v0.0.35 — Remove Band-Based Error Filter

**Date**: 2026-08-02 19:53
**Severity**: Low
**Component**: `apps/api/src/grading` (error filtering), version bump, docs
**Status**: Resolved

---

## What Happened

Ran `/ak-ship official` to promote `develop` → `main` as **v0.0.35** via PR [#120](https://github.com/vinh19410/Ieltswritingaigrader/pull/120). Shipped content was already merged to `develop` in PR #119 (issue #118): grading no longer post-filters inline errors by `overallBand`. `filterErrorsByBand` and its `overallBand` plumbing are removed from `apps/api/src/grading`. Essays scoring band ≤6.0 now surface all severities (minor/low included); error volume is bounded by the grading prompt, not a downstream filter.

Version bumped 0.0.34 → 0.0.35 in root, `apps/api`, and `apps/web` `package.json`. Fixed two stale docs (`task1-error-taxonomy.md`, `codebase-summary.md`) still describing the removed band filter — docs drift from a merge that landed without a doc pass.

**Tests**: `pnpm --filter @writebuddy/api test:grading` → 213/213 pass.
**Review**: 0 critical, 0 informational — clean dead-code removal, no lingering references to the removed filter or its plumbing.

**Ops snag**: local `develop` was stale — 2 commits behind `origin/develop`, 4 behind `origin/main`. Had to fast-forward local `develop` to `origin/develop` before shipping. Verified `origin/main`'s 4 extra commits were merge bubbles with no unique content via an empty three-dot diff (`git diff develop...main` produced nothing) before trusting the fast-forward was safe.

---

## The Brutal Truth

This one was uneventful, which is worth writing down precisely because most ship entries in this journal are not. The actual code fix (issue #118) was small and mechanical — delete a filter function and its wiring — but it had shipped to `develop` a while back without anyone re-checking whether the docs still matched reality. `task1-error-taxonomy.md` and `codebase-summary.md` kept describing behavior that no longer existed. That is the boring, recurring failure mode here: code changes merge clean, docs quietly rot, and nobody notices until the next ship forces a review pass.

The stale local `develop` is the other recurring annoyance — a five-second `git status` check would have caught it before wasting a cycle assuming the working tree was current.

---

## Technical Details

- Removed: `filterErrorsByBand` function and all `overallBand` parameter plumbing through the grading call chain in `apps/api/src/grading`.
- Effect: band ≤6.0 essays now receive inline errors of every severity (previously minor/low severities were filtered out below a band threshold); volume control is now solely the grading prompt's responsibility.
- Version: `0.0.34` → `0.0.35` across root, `apps/api`, `apps/web` `package.json`.
- Docs fixed: `task1-error-taxonomy.md`, `codebase-summary.md` (both still referenced the removed filter).
- Test command: `pnpm --filter @writebuddy/api test:grading` — 213/213 pass.
- Git: local `develop` was 2 commits behind `origin/develop` and 4 behind `origin/main`; `git diff develop...main` was empty, confirming `origin/main`'s extra commits were merge bubbles only.

---

## What We Tried

1. Checked local branch state before shipping — found `develop` stale against both remotes.
2. Fast-forwarded local `develop` to `origin/develop` rather than assuming local state was authoritative.
3. Verified `origin/main`'s ahead-commits were content-free (merge bubbles) via three-dot diff before proceeding with the promotion — did not skip this check just because the diff "should" be empty.
4. Ran full grading test suite and a review pass before opening the promotion PR.

---

## Root Cause Analysis

- **Doc drift**: PR #119 changed grading behavior but did not update the two docs describing the old band-filter behavior. No CI gate ties grading-logic changes to doc updates, so it depends entirely on the shipper catching it at release time.
- **Stale local branch**: no automated check before `/ak-ship official` confirms local branches match remote; relies on the operator remembering to `git fetch`/`git status` first.

---

## Lessons Learned

- A merged PR that changes user-facing grading behavior is not "done" until the docs that describe that behavior are checked — treat doc staleness as part of the acceptance criteria for issue #118, not a follow-up.
- Before any ship, verify local branch state against both `origin/develop` and `origin/main` explicitly; don't assume the last session left the tree current.
- When a branch appears ahead by N commits, verify with a three-dot diff before treating it as risk — merge bubbles look scary in `git log --oneline` counts but carry zero content.

---

## Next Steps

- [x] PR #120 merged: `develop` → `main`, v0.0.35 live.
- [x] Issue #118 closed (acceptance criteria met; merged into default branch).
- [ ] No further action required for this ship; monitor next band ≤6.0 grading output in production for expected increase in surfaced minor/low errors.

---

*Authority: chronological work record only — not product/ADR authority.*
