---
title: Ship develop main iPad collocation lg release
date: 2026-08-16
summary: "Promote develop -> main v0.0.44: PR #205 iPad collocation xl 1280 to lg 1024 + prewarm reports 8dcc456f; 1172/1172 tests, typecheck 5/5, 0 review findings; ak plan resolve --issue 204 matched issue 196 — did not close it."
---

# Ship: develop → main — v0.0.44 iPad Collocation lg Release

**Date**: 2026-08-16 17:33
**Severity**: Medium
**Component**: release promotion (develop → main), EssaySubmission layout (collocation breakpoint)
**Status**: Resolved

---

## What Happened

Official ship session to promote `develop` → `main` as **v0.0.44**, same release-PR pattern as #195/#199/#203. Payload already on develop:

- Issue #204 / PR #205 (`2626e896` / `e4555891`): collocation right frame on `EssaySubmission` dropped from `xl` 1280 to `lg` 1024 via `getEssaySubmissionLayout`. Custom stays hidden. DeviceGuard and Full Test exam pane untouched.
- `docs(prewarm): add learning-content prewarm run reports` (`8dcc456f`).

Merged `origin/main` into `develop` before tests (`8e2e6e6c`, includes PR #203 / v0.0.43).

**Tests**: focused layout 12/12; `pnpm test` **1172/1172** (api 906, web 157, contracts 109); `pnpm run typecheck` 5/5.
**Review**: 0 critical, 0 informational. No ship-gate blocker.
**Version**: root `package.json` only, 0.0.43 → 0.0.44.

---

## The Brutal Truth

Last official ship the gate caught a TS2367 that `tsx --test` never saw, plus someone else's uncommitted prewarm hardening. This time it had nothing to chew on. That should feel like the protocol working. It mostly feels like we got lucky the payload was a 53-line helper, not another framework rewrite.

The real kick in the teeth is `ak plan resolve --issue 204`. Best match was issue **196** (admin AI-surfaces, `Ieltswritingaigrader/260815-0211`) because a pile of plans share branch `develop`. Closing that hit would have completed the wrong plan. The iPad plan file is already `status: completed`. The flag asked for an issue number and ignored it.

---

## Technical Details

- `showGuide = width >= 1024`; `showCollocations = showGuide && !isCustomQuestion`; sizes 22/56/22 | 22/78 | 100. One `layout` object (`width: isLg ? 1024 : 1023`). `isXl` gone from `EssaySubmission`.
- Graph after v0.0.43 (`5639cff`): PR #205 → `8dcc456f` → merge main `8e2e6e6c`.
- Tester: 12/12 in 186ms; `CI=true pnpm test` 1172/1172 in 47.255s (api 906 / 9.55s).
- Pre-landing (`8e2e6e6` vs `origin/main` `8f0b638`): 0 critical, 0 informational.
- Verified: `ak plan resolve --issue 204 --json` → `best.issue_number: 196`.

---

## What We Tried

1. Merged `origin/main` first so the suite ran against the v0.0.43 squash.
2. Ran focused layout, then 1172 + typecheck — did not trust the beta worktree's 157 web tests.
3. Did **not** complete the resolve hit. Plan `plans/260816-1558-show-ipad-collocation-right-frame/plan.md` was already completed in-file.

---

## Root Cause Analysis

- **No gate blocker**: last ship's failures (`tsx --test` skips types; shared working tree) were not in this diff. A clean gate after a dirty one is not proof the protocol improved.
- **Wrong plan resolve**: store matches `branch: develop`, not `--issue`. `--issue 204` is decoration.

---

## Lessons Learned

- Read `best.issue_number` before mutating. Never complete a plan because the resolver pointed at it.
- Do not skip merge-main-first just because this payload was small.
- Helper tests at 1024/1023 prove the helper, not `matchMedia`. Mini Safari QA did not run (Clerk storage expired).

---

## Next Steps

- [ ] Open/merge the develop → main release PR (pattern #195/#199/#203). Owner: ship lead, same session.
- [x] Version bump root only 0.0.43 → 0.0.44. Do not touch `apps/web` or `apps/api` package.json.
- [x] Leave issue 196 / plan `260815-0211` pending. Do not mark any other plan completed.
- [ ] Optional after Clerk refresh: QA Mini/Air at 1024/1180. Tight editor → 18/64/18, not hide-guide.

---

*Authority: chronological work record only — not product/ADR authority.*

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
