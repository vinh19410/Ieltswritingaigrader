---
date: "2026-07-23 22:51"
session: "official develop to main ship"
version: "0.0.28"
status: "resolved"
authority: "chronological-work-record-only"
---

# Release v0.0.28 — Official ship develop → main

**Date**: 2026-07-23 22:51  
**Severity**: High (blocked by production-critical rewrite/cache defect mid-ship)  
**Component**: Admin Ops Console + IELTS writing framework + rewrite collocation gate  
**Status**: Resolved

## What Happened

Official ship `develop` → `main` for **v0.0.28** (bump `0.0.27 → 0.0.28` across root/web/api). Payload:

1. **Admin Ops Console** (#66/#67/#68): allowlist `AdminGuard`, `/admin` usage/cost dashboard + feedback inbox; fail-closed empty allowlist; nested Mongo operator coerce fixed on usage stats.
2. **IELTS writing framework** (#69 / PR #70): canonical Task 1/2 structure for sample generation, rewrite, and coaching; public sample GET cache-only; deploy-owned prewarm/activate/rollback; eval/gate tooling.
3. **Last-minute hard gate**: rewrite collocations must be **exactly 10 essay-matched phrases** — no partial lists under `enforceFramework`.

Pre-landing review found **1 critical** that stopped the train. Fix landed in `77004f5` (`fix(grading): enforce exact collocation match for official v0.0.28`). After fix: unit **391/390** (new regression) → suite **390/390** green; deploy-workflow + `check` green; review critical cleared (7 informational remain).

## The Brutal Truth

This is the kind of bug that makes you want to throw the laptop. We spent days hardening framework structure, eval gates, prewarm, deploy ordering — and almost shipped a silent money leak because someone (us) thought “partial collocations are better than fail” under framework mode.

The real kick: **unit suite was green** and still would have burned OpenAI + quota forever on the first LLM drift. Tester report GREEN. Pre-landing review caught what tests never exercised: `matchedCollocations.length >= 5` accept path. If review had waved it as “informational,” production rewrites would re-bill on every `POST .../rewrite` after the first partial persist. Exhausting. Correctable only because someone read the cache contract against the parser branch.

## Technical Details

**Defect (pre-fix, `parseGeneratedRewriteResponse` + `enforceFramework: true`):**

- Framework path filtered to matched phrases and accepted when `matchedCollocations.length >= 5`.
- Persisted **5–9** collocations while public contract still required **exactly 10**:
  - `packages/contracts` — `improvedEssayCollocationsSchema` / rewrite schemas `.length(10)`
  - `grading-rewrite-cache.ts` — hit only when `length === 10 && missingPhrases === 0`
  - submission rewrite replay same rule
- Result: first “successful” rewrite with collocation drift → permanent cache miss → re-call provider (up to 2 attempts) → re-reserve quota (`TierAwareQuotaGuard`; release only when `providerStarted === false`).

**Fix A (user choice) — strict 10, unified path:**

```ts
// Reject any missing phrase; framework and non-framework same rule
if (preparedCollocations.missingPhrases.length > 0) {
  return {
    ok: false,
    reason: `Rewrite response collocations did not match improved essay: count=${...}`,
  };
}
// always return preparedCollocations.collocations (length 10, all matched)
```

Regression: framework payload with 5 real + 5 invented phrases → `ok: false`, reason matches `/collocations did not match/` and `/count=5/`.

**Verification:** 390/390 unit; deploy-workflow validator pass; build/typecheck 8/8; post-fix critical = 0.

## What We Tried / Alternatives

| Option | Meaning | Outcome |
|---|---|---|
| **A — Strict 10** | Reject any unmatched collocation; unified framework/non-framework | **Chosen** — preserves contract + cache hit invariant |
| B — Widen contract | `.min(5).max(10)` + cache/replay/web updates | Rejected for this ship — larger surface, product still wants 10 |

Did not “ship and monitor.” Did not leave partial accept with a TODO. Fixed at parser before merge.

## Root Cause Analysis

Not “LLM is flaky.” Root cause: **two writers of truth**. Framework branch locally redefined “valid collocations” as ≥5 matched while cache, schema, and non-framework path still meant exactly 10 matched. Partial-accept was a well-intentioned soften for structure-valid drafts — and it violated the only invariant that makes rewrite caching cheap. Tests only covered full-10 happy paths; the partial branch was untested dead rope until review pulled it.

## Decisions Made

| Decision | Why |
|---|---|
| Ship Admin + framework together as v0.0.28 | Both already on develop; single production train |
| Fix A: strict 10, unified path | Contract/cache already length-10; partial persist is a re-bill bomb |
| Block ship on critical, not informational | Cache/money loop is ship-stop; admin UX/date defaults are not |
| Journal = chronological record only | Product authority stays in `docs/` + changelog |

## Lessons Learned

1. **Any path that persists rewrite must pass the same cache-hit predicate the reader uses.** Soften generation ≠ soften storage contract.
2. **Green suite ≠ production-safe** when the dangerous branch has no regression. Add the failure case the review found *before* the next “helpful” threshold.
3. Pre-landing review earned its keep: one critical beat days of framework work that would have looked “done.”
4. Prefer fail + repair loop over partial persist when the artifact is billed and cached.

## Next Steps

- Owner: ops — production deploy after merge; sample-framework prewarm/activate remains operator-controlled (`IELTS_WRITING_FRAMEWORK_VERSION`, image hosts, inventory dry-run).
- Owner: API — watch rewrite error rate post-ship (stricter structure + strict collocations → more 500 after repair attempts; quota kept when `providerStarted: true`).
- Owner: follow-up (non-blocking) — admin gate 5xx UX, usage-stats date default/cap, guard composition e2e, deploy first-activate cost notes (from 7 informational).
- Do **not** promote this journal into product authority; update `docs/` only if runtime behavior changes again.

## AgentWiki

AgentWiki publish **skipped** — `agentwiki` CLI not found; no AgentWiki MCP document/share tools available in session. Local file is source of truth:

`plans/journals/260723-2251-official-ship-v0028-develop-main.md`

## Unresolved Questions

None for the ship decision itself. Ops still owns first production prewarm/activate timing and host allowlist match.

---

Status: DONE  
Summary: Official v0.0.28 ship record — Admin Ops (#66–68) + writing framework (#69/#70); critical partial-collocation cache miss fixed via strict-10 (Fix A); gates green.  
Concerns/Blockers: None remaining for journal; production prewarm/activate still operator-owned after merge.
