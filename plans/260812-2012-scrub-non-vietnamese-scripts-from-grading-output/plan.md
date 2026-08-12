---
title: "Scrub non-Vietnamese scripts from grading output"
description: "Fix production bug where LLM leaks Hebrew/other non-Latin glyphs into Vietnamese grading feedback fields (e.g. 'בלבד' in upgradeHint)."
status: pending
priority: P1
effort: "0.5d"
tags: [bug, grading, llm-output, sanitizer]
created: 2026-08-12
---

# Scrub non-Vietnamese scripts from grading output

## Overview

Production bug: gpt-4o-mini occasionally code-switches and drops a non-Latin word into an otherwise Vietnamese feedback field. Observed on production shared link `writebuddy.io.vn/shared/gMm7QvHGk8EKzIENNctayQ`:

> "Hãy giải thích sâu hơn vì sao sự phối hợp giữa gia đình và nhà trường hiệu quả hơn trách nhiệm của một bên **בלבד**."

The Hebrew word "בלבד" means "only/alone". The prompt says "in Vietnamese" but never constrains script; response validation checks structure only. This plan adds a two-layer defense (prompt hint + server-side sanitizer with essay-origin guard) at the API boundary — NOT the shared contracts — so historical persisted docs still parse.

Root cause: classic LLM language-leak / code-switch; no output-script invariant enforced.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | No non-Latin script glyph reaches persisted grading result unless it appeared in learner input | P1 |
| 2 | Existing retry machinery covers language leaks (reject on non-final attempt, strip on final) | P1 |
| 3 | Zero changes to `packages/contracts` schemas so persisted grading_results still parse | P1 |
| 4 | Observability: warn-log every sanitizer activation (reject and strip) with field path + captured glyphs | P2 |

## Non-Goals

- Not extending sanitizer to rewrite pipeline (`grading-rewrite-*`, `improvedEssayCollocations`, `fullEssayRewrite`) — follow-up.
- Not touching `phonetic` IPA fields (legitimately non-Latin).
- Not backfilling historical grading_results docs.
- No language-detection library (franc/cld3). JS `\p{Script=...}` regex is sufficient.
- No Unicode confusables / homoglyph handling.
- No model change, no second-pass LLM verification.
- No YAGNI flag from user → deliver full scope; do not trim.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Sanitizer module + unit tests](./phase-01-sanitizer-module.md) | Pending |
| 2 | [Phase 2: Prompt hardening + wire into parser with attempt-aware policy](./phase-02-prompt-and-parser-wireup.md) | Pending |
| 3 | [Phase 3: Verification, observability check, manual repro](./phase-03-verify-and-observe.md) | Pending |

## Success Criteria

- [ ] Fixture "…của một bên בלבד." → strip yields "…của một bên." (no orphan space before period)
- [ ] Fixture where Hebrew glyph appears in Essay input → sanitizer PASSES it through (essay-origin guard)
- [ ] On non-final attempt, non-essay-origin glyph → `GradingResponseRejection`, retry consumes attempt 2
- [ ] On final attempt, survivable non-essay-origin glyph → stripped + `logger.warn` fired; grading still returns 200
- [ ] On final attempt, strip that would leave a required `.min(1)` field empty → still rejected (no blank persist)
- [ ] Diff introduced by THIS plan does not touch `packages/contracts/` (validated against the pre-Phase-1 baseline commit — working tree carries unrelated in-flight contract changes from subCriteria-cap work; do not conflate the two)
- [ ] All Vietnamese-designated + English fields in `GeneratedGradingResponse` walked (single traversal, no per-field enumeration)
- [ ] Full unit + integration test suite green (`pnpm --filter @writebuddy/api test`)
- [ ] Typecheck green (`pnpm run typecheck`)

## Risks & Assumptions

- **Assumption:** `essaySubmissionSchema.content` (learner essay) is normally Latin/English. Guard "char appears in essay/question ⇒ allow" handles the rare non-Latin learner input safely.
- **Assumption:** `wordCountWarning.messageVi` is server-generated (verified: `apps/api/src/grading/word-count-warning.ts:29`), so it is out of the sanitizer path.
- **Risk:** Silent strip on final attempt could leave orphan punctuation. Mitigation: cleanup pass — collapse `\s+([.,;:!?])` → `$1`, then `\s{2,}` → ` `, then trim.
- **Risk:** Strip on final attempt empties a required `.min(1)` field (`logicAnalysisItem.problem`, `strengthsSummary[]`, `vocabularyEnhancements.*`); runtime read paths do NOT re-parse via `gradingResponseSchema`, so a blank field would silently persist and render as an empty UI cell. Mitigation: on final attempt after strip, re-run `generatedGradingResponseSchema.safeParse` and reject if it fails (see Phase 2).
- **Risk:** Sanitizer applied at contract layer would break persisted-doc reads. Mitigation: sanitizer lives in `apps/api/src/grading/`, called only from `parseValidatedGradingResponse`.
- **Risk:** Denylist misses a rare script that later leaks. Mitigation: use `\p{Script=Latin}` / `\p{Script=Common}` / `\p{Script=Inherited}` allowlist internally — anything else counts as "foreign", so the check is exhaustive by construction (framed as a positive allowlist even though it acts as a global denylist for coverage).
- **Risk:** Working tree already has uncommitted changes to `packages/contracts/src/grading-contracts.ts`, `apps/api/src/grading/grading-prompt-builder.ts`, and `apps/web/src/app/components/grading-sub-criteria-grid.tsx` from unrelated subCriteria-cap work. Mitigation: commit or stash those before Phase-1 edits so this plan's diff reviews cleanly (see Phase 2 Sequencing precondition).

## Rollback

Bug fix is additive. Revert = drop the single sanitizer call site in `parseValidatedGradingResponse` and delete the new module + prompt line. No schema migration, no persisted-data change.

<!-- slug: scrub-non-vietnamese-scripts-from-grading-output -->
