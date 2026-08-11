---
phase: 4
title: "Tests, monitoring, and acceptance"
status: pending
priority: P1
effort: "0.5d"
dependencies: [2, 3]
---

# Phase 4: Tests, monitoring, and acceptance

## Overview

Khóa acceptance: unit tests cho repair/prompt/structure; regression Task 1; optional live smoke Task 2; post-fix failureCode snapshot so với baseline Phase 1. Gate cook = metrics khách quan trong plan root.

## Requirements

- Functional: unit coverage cho code extraction + Task 2 prompt strings + gen-mode bounds if changed.
- Functional: existing rewrite service/generation tests still green; Task 1 cases untouched behavior.
- Functional: post-fix baseline comparison (same query as Phase 1) on staging/dev after smoke.
- Non-functional: no secret in reports; no production write from tests.

## Architecture

Test layers:
1. Unit — prompt builder, structure validator, parseGeneratedRewriteResponse fixtures (framework-valid Task 2 essay length).
2. Service — grading-rewrite.service tests (cache + generate paths).
3. Manual/live smoke — grade one Task 2 → open results → reopen detail → (optional) share with cache.

Monitoring:
- Reuse `ai_usage_logs.failureCode` — no new schema unless gap found in Phase 1 (avoid scope).

## Related Code Files

- Tests under: `apps/api/src/grading/*.test.ts`, structure validator tests
- Web tests only if Phase 3 touched display model
- Report: `plans/260811-2018-.../reports/acceptance-task2-rewrite-reliability.md`

## Implementation Steps

1. Add/extend unit tests listed in Success Criteria of Phase 2.
2. Run `pnpm --filter @writebuddy/api test` (grading-focused) + `pnpm run typecheck`.
3. Live smoke Task 2 (≥1, prefer ≥3): success → cache fields on grading_results.
4. Re-run Phase 1 aggregation on same env; record delta vs baseline.
5. Write short acceptance note; mark plan criteria.

## Success Criteria

- [ ] Unit suite green for touched files.
- [ ] Task 2 e2e success rate ≥ 80% on smoke sample **or** documented residual with known failureCode.
- [ ] Top pre-fix failureCode reduced ≥ 50% when baseline had enough volume; else qualitative “mapper+prompt shipped + smoke green”.
- [ ] Task 1 rewrite regression smoke/unit green.
- [ ] Acceptance report path linked from plan.

## Risk Assessment

- **Live smoke blocked by missing OPENAI_API_KEY:** signal = cannot measure 80%. Response: unit gates + code review of failure modes; mark acceptance partial with explicit gap.
- **Low traffic after fix:** signal = no post-fix log volume. Response: rely on live smoke sample size ≥10 if possible, else ≥3 + unit.
