# Release v0.0.37 — Task 2 Rewrite Alignment Payload Cap (develop→main)

**Date**: 2026-08-11 22:26
**Severity**: High
**Component**: grading (Task 2 rewrite prompt-builder, alignment payload)
**Status**: Resolved (shipped)
**Ship mode**: official (develop → main), patch 0.0.36 → **0.0.37**, PR [#176](https://github.com/vinh19410/Ieltswritingaigrader/pull/176) (`ab8646b0`)

## What Happened

Official promotion of `develop` to `main` as **v0.0.37**. Single patch: cap Task 2 rewrite alignment payload to stop `word_over_max` from eating the rewrite stage. Rewrite prompt was forwarding all 8 sentence corrections + the full `logicAnalysis` array into the 300-word rewrite, blowing the ceiling on dense-feedback essays. Production rewrite success on affected accounts sat at **34.6%**, dominated by `word_over_max`.

Fix caps the prompt-builder layer at **3 sentence corrections** (ranked by severity) + **2 reasoning chains** (paragraph order). Full lists still stored on the grading response and still UI-rendered — only the alignment *prompt* sees the capped slice.

## The Brutal Truth

This one stings because the math was always there and nobody did it until production started bleeding. 300-word rewrite ceiling minus the body framework skeleton leaves roughly **60–90 words** for alignment content. Each correction realization costs ~15–20 words, each reasoning chain ~25–30 words. Stuffing 8 corrections + the entire `logicAnalysis` array was never going to fit — yet that is exactly what the prompt builder did. We shipped a rewrite stage that only worked on light-feedback essays and silently degraded to a hard failure on the essays that needed rewriting most.

The M1 finding from code review is almost more embarrassing: a comment claimed "grading already orders by impact" over `logicAnalysis`. It does not. Only `sentenceCorrections` is severity-ranked; `logicAnalysis` arrives in paragraph order. So the naive "take the first N" was never taking the highest-impact reasoning — it was taking the first paragraphs. A misleading comment laundered a wrong assumption into working code.

## Technical Details

**What shipped:**
1. Task 2 rewrite alignment payload capped at 3 sentence corrections (severity-ranked) + 2 reasoning chains (paragraph order)
2. M1 comment accuracy fix: corrected "grading already orders by impact" — `logicAnalysis` is NOT ranked, only `sentenceCorrections` is
3. Full correction + reasoning lists remain in storage and UI render; only prompt-builder alignment slice is capped

**Word budget math:**
- 300-word rewrite ceiling − body framework ≈ **60–90 words** available for alignment
- Per correction realization ≈ 15–20 words → 3 corrections ≈ 45–60 words
- Per reasoning chain ≈ 25–30 words → 2 chains ≈ 50–60 words
- 3 corrections + 2 chains lands inside budget; 8 corrections + full array never could

**Ship gates:**
- `pnpm test`: **873/873 pass** (659 API + 128 web + 86 contracts)
- `pnpm run check` (typecheck): **5/5 green**
- Pre-landing review: **0 critical** issues

**Production signal:**
- Rewrite success on affected accounts: **34.6%** pre-fix (dominated by `word_over_max`)

## What We Tried

- Capped at the prompt-builder layer rather than truncating at storage or UI — preserves the full feedback contract for display and audit, only changes what the rewrite model sees.
- Ranked `sentenceCorrections` by severity (already-ranked field) so the cap keeps the highest-impact corrections.
- Took `logicAnalysis` in paragraph order (2 chains) once M1 confirmed it is not ranked — no false "top-N by impact" assumption.
- Rejected alternatives: shrinking the body framework (would weaken rewrite structure), raising the 300-word ceiling (out of scope, contract-level), dropping alignment entirely (defeats the rewrite purpose).

## Root Cause Analysis

Two compounding failures:

1. **No word-budget accounting on the prompt builder.** The alignment payload was assembled by forwarding the full feedback arrays without measuring realized token cost against the rewrite ceiling. The 300-word cap was enforced downstream by the rewrite stage's own validator, which is the wrong place — by then the prompt had already over-promised and the model produced a too-long draft that got rejected as `word_over_max`.

2. **Misleading comment laundered a wrong assumption.** The "grading already orders by impact" comment applied to `logicAnalysis`, which is paragraph-order, not impact-order. Code that trusted the comment took the first N chains as if they were the highest-impact ones. Comment was wrong; nobody verified against the grader's actual ranking contract.

Both are the same disease: **trusting intermediate representations without measuring them against the downstream constraint.**

## Lessons Learned

- When a stage has a hard budget (word/token count), the layer that *assembles the prompt* must measure realized cost against that budget — not defer enforcement to a downstream validator that can only reject after the fact.
- Comments that assert ordering/ranking are load-bearing. Verify them against the source contract before relying on them for slicing. "Take first N" is only safe when you know the input order.
- Production success rate (34.6%) is the signal that should have triggered this investigation the moment it dropped below ~80%. We let it ride too long.
- Prompt-builder = integration point between feedback data and model budget. Treat it as a real contract boundary with its own tests, not glue code.

## Decisions

- **Cap at 3 corrections + 2 chains** — fits the 60–90 word alignment budget with margin; preserves highest-severity corrections and first two paragraph-order reasoning chains.
- **Cap at prompt-builder layer only** — no schema, persistence, or contract change. Full lists still stored and UI-rendered. Backwards-compatible.
- **Patch bump** 0.0.36 → **0.0.37** (prompt-builder-only, no API break).
- **Mode**: official, target `main` from `develop`.
- **Fix M1 comment** in the same PR rather than deferring — comment accuracy is cheap and prevents the next dev from re-trusting the wrong assumption.

## Next Steps

| Item | Owner | When |
|------|-------|------|
| Monitor production rewrite success rate post-deploy; expect climb from 34.6% | grading | within 48h of ship |
| If success stays <90% after this cap, investigate remaining `word_over_max` residuals (possibly body framework too verbose) | grading | next iteration |
| Add a prompt-builder unit test asserting alignment payload realization ≤ budget (prevent regression) | grading | next test pass |
| Audit other prompt builders for the same "forward full array, trust downstream validator" pattern | grading | opportunistic |
| Consider whether `logicAnalysis` should carry an impact rank (would let future caps select highest-impact chains) | grading | backlog |

## Verification (snapshot)

- Tests: 873/873 (659 API + 128 web + 86 contracts)
- Typecheck: 5/5 green
- Review: 0 critical
- Version: **0.0.37** on main via official develop→main ship
