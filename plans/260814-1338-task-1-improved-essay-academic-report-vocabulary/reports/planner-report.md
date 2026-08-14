# Planner Report — Task 1 improved essay academic report vocabulary

Date: 2026-08-14. Branch: develop. Mode: fill scaffolded plan, FINAL design (no redesign).

## Deliverables

- `plans/260814-1338-task-1-improved-essay-academic-report-vocabulary/plan.md` — filled
- `plans/260814-1338-task-1-improved-essay-academic-report-vocabulary/phase-01-start.md` — filled, retitled "Task 1 academic report vocabulary guidance in rewrite prompt"
- `plans/260814-1338-task-1-improved-essay-academic-report-vocabulary/phase-02-prompt-tests-and-regression-verification.md` — filled, dependencies [1]

## Evidence verified (re-grepped, not copied from scout)

- `apps/api/src/grading/grading-rewrite-prompt-builder.ts:185` `buildFullEssayRewritePrompt()`; `:195` `isTask1`; `:221-229` Task 1 system branch; `:249` unified collocation bullet (replace target); `:310-319` user "Rules for topicCollocations", `:313` "Choose topic-specific phrases..." (conflict with goal); `:92-105` `describeCollocationRepairs` (verbatim repair path)
- `apps/api/src/ielts-writing-framework/ielts-writing-framework.ts:23` exported `normalizeWritingQuestionType`; `:27-42` `buildGenerationRules` 3-way map/process/chart branch — mirror target
- `packages/contracts/src/improved-essay-collocation-alignment.ts:61-68` `hasCompleteImprovedEssayCollocationMatch` = exactly 10 + zero missing (case-insensitive substring, `:27-35`) — motivates lexicon-consistency line
- `apps/api/src/grading/grading-rewrite-prompt-builder.test.ts:157` 'Task 1 prompt regression' pattern; fixtures `:6-18`; runner = node:test + node:assert/strict
- Callers of builder (complete list): `apps/api/src/grading/grading-rewrite-generation.ts:12,80` (production), `apps/api/src/grading-evals/call-writing-framework-surface.ts:5,105` (eval). No signature change → zero caller edits.

## Controller-premise corrections (verified, design untouched)

1. Test runner: NOT vitest. `apps/api/package.json` uses `node --import tsx --test`. Focused command: `cd apps/api && node --import tsx --test src/grading/grading-rewrite-prompt-builder.test.ts`; suites: `pnpm --filter @writebuddy/api test:grading` / `test`; typecheck via turbo. Plans use verified commands.
2. Cross-plan scan: controller said "no active plan touching these files" — false. In-progress `plans/260728-1435-fix-rewrite-repair-word-over-max-conflict/` edits repair text in the same file (`plan.md:23`); in-progress `260723-1201` and pending `260707-1543` also reference it. Kept `blockedBy: []` per controller instruction (regions disjoint: repair blocks vs collocation rules; no hard dependency) but documented overlap + post-merge re-test in Risks of plan.md and phase-02.

## Design decisions locked into phases (per FINAL list, not re-opened)

- Prompt-only, `isTask1`-gated: system bullet replacement (selective/academic/comparison-report + type-aware hint lines chart-trend/static-comparison/map-spatial/process-stage), user rules line Task 1 variant, lexicon-consistency rewrite-body line
- Hard constraints recorded: exactly 10; verbatim rule; IPA rules; meaningVi <12 words; upgradedBands; wordCount; Task 2 byte-identical; no contracts/UI changes
- Rejected semantic-fallback recorded in plan.md Out of Scope + Risks (monitor repair rate instead)
- Chart hint line carries both trend + comparison examples with pick-by-evidence wording — `type` alone cannot distinguish time-series vs static (framework else-branch precedent `ielts-writing-framework.ts:37-38`)

## Unresolved questions

None.
