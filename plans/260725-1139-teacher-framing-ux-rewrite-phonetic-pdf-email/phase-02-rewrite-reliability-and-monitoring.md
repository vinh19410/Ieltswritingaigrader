---
phase: 2
title: "Rewrite reliability and monitoring"
status: completed
priority: P1
effort: "1d"
dependencies: []
---

# Phase 2: Rewrite reliability and monitoring

## Overview

Cut frequent “Bài viết cải thiện” failures by fixing API repair for collocation verbatim mismatches, raising token budget, enforcing a 90s wall-clock budget, and logging structured failure codes. Keep existing frontend single-manual-retry UX. Must complete before Phase 3.

## Requirements

- Functional: When validation fails with collocation-not-in-essay, repair prompt must include explicit verbatim collocation repair instructions (not only framework structure repairs).
- Functional: Gate unconditional “Expand to at least 260 words / CRITICAL REPAIR structure” text so it appears **only** for framework issue codes — absent for collocation-only repairs (red-team F9).
- Functional: Raise `REWRITE_MAX_COMPLETION_TOKENS` from 3000 to 4000. Model default is `gpt-4o-mini` (`grading-rewrite.service.ts`).
- Functional: Enforce **90s total** wall budget across initial+repair OpenAI calls; typed timeout error.
- Functional: `validate()` returns `{ ok:false, code, reason }` with enum codes (`collocation_mismatch`, `framework_structure`, `invalid_json`, `timeout`, `provider`, …); persist `failureCode` on `AiUsageLogEntry` (extend types; do not regex prose).
- Non-functional: Do not widen frontend retry budget beyond current 2 attempts; do not auto-refund quota in this phase.
- Expansion: Soft-normalize collocation hyphen/space = YAGNI unless measured.

## Architecture

Evidence: `grading-generated-rewrite-response.ts` rejects when any of 10 collocations missing from essay; `buildFullEssayRewritePrompt` repair path only calls `describeWritingStructureRepairs()` — collocation issues get empty repair advice → dual-attempt fail.

```text
parse fail (collocation)
  → previousIssues includes "collocations did not match..."
  → NEW: describeCollocationRepairs(issues) appended to repair system/user prompt
  → second generation attempt
  → on final fail: log failureCode
```

## Related Code Files

- Modify: `apps/api/src/grading/grading-rewrite-prompt-builder.ts`
- Modify: `apps/api/src/grading/grading-rewrite-generation.ts` (token constant / wiring)
- Modify: `apps/api/src/grading/grading-openai-runtime.ts` or rewrite-specific token export
- Modify: `apps/api/src/grading/grading-generated-rewrite-response.ts` (optional clearer reason codes)
- Modify: usage logging path used by rewrite (`ai_usage_log` writers)
- Test: `apps/api/src/grading/grading-generated-rewrite-response.test.ts`
- Test: new/extended prompt-builder tests asserting collocation repair block present when issues mention collocations
- Read-only: `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx` (no change unless error message i18n)

## Implementation Steps

1. Add `describeCollocationRepairs`; wire repair branch; **gate** expand-to-260 block on framework codes only.
2. Change validate result to discriminated `{ ok, code?, reason? }`; extend `AiUsageLogEntry` + index note.
3. Bump tokens 3000→4000; add 90s wall budget in rewrite generation/service.
4. Tests: (a) collocation-only repair has collocation block and **no** expand text; (b) framework repair still has expand/structure guidance; (c) failureCode logged; (d) timeout budget unit test.
5. Optional live smoke after cook.

## Todo

- [x] Collocation repair prompt block
- [x] Token budget bump
- [x] Structured failureCode logging
- [x] API unit tests

## Success Criteria

- [x] Repair prompt for collocation mismatch is non-empty and actionable (test-locked).
- [x] Token limit updated and covered by test or snapshot of request builder.
- [x] Final rewrite failures emit a stable failureCode field in logs.
- [x] Frontend still caps at 2 user-visible attempts (unchanged — frontend files not touched).

## Risk Assessment

- Soft-matching collocations could accept wrong phrases — keep out unless measured.
- Higher tokens = higher cost/latency — 4000 is bounded; monitor timeouts (F3).
- Quota still consumed after providerStarted — document; do not silently change billing without product sign-off.
