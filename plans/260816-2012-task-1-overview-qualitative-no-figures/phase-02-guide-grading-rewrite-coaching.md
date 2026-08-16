---
phase: 2
title: "Guide, grading, rewrite coaching"
status: pending
priority: P1
effort: 4h
dependencies: [1]
---

# Phase 2: Guide, grading, rewrite coaching

## Overview

Dong bo teaching + grading + improved-essay voi hop dong phase 1. Tach Task 1 wording khoi Task 2 rewrite snapshot. Bump GUIDE version. Sweep (a)/(c) phai ship cung rubric moi.

## Context links

- Guide matrix: `apps/api/src/writing-questions/writing-guide-task1-system-prompt.ts:38-44`
- Sweep (a): `apps/api/src/grading/grading-prompt-builder.ts:174,181`
- Rewrite shared: `apps/api/src/grading/grading-rewrite-prompt-builder.ts:260,288-290`
- Task 2 snapshot: `apps/api/src/grading/grading-rewrite-prompt-builder.test.ts:388-445`
- GUIDE version: `packages/contracts/src/writing-question-contracts.ts:59`
- Rewrite cache (de stale): `apps/api/src/grading/grading-rewrite-cache.ts`

## Requirements

- Functional: `overviewHint` day features, khong quote so. Matrix them similarities/differences. Process: count-words + start→end + linear/cyclical — khong bat “5 stages”.
- Functional: Grading (a) = overview present + main features, **khong doi numeral**. (c) = figures o body; Band 5 “no data” = thieu so **o body**. `:174` = category/trend names, khong quoted values. Descriptor Band 6 **giu verbatim**. Coach **override** cach doc Band 6/5: figures/data = body. Khong raise `INCOMPLETE_OVERVIEW` / `WEAK_OVERVIEW` chi vi overview thieu digit. Khong tru TA vi so trong overview hoc vien. Khong doi `descriptorAnchor` taxonomy (quote official).
- Functional: Rewrite Task 1: exception “preserve all data” **va** “preserve every relevant source fact from the visual” — overview generalize/strip figures; body giu so. HARD LIMITS Task 1: 2-3 cau + no-figures. Exception thang visual-preserve.
- Functional: `overview_specific_figures` dong bo 3 registry: `WritingStructureIssueCode` (phase 1) + `STRUCTURE_ISSUE_CODES` + eval regex `call-writing-framework-surface.ts:164`. Test `extractStructureIssueCodes` parse reason-string. **Bo `overall_sentence_count` khoi `shouldRequireExpansion`** (4 cau overview khong duoc “expand to 160 words”).
- Non-functional: Task 2 rewrite prose byte-identical **sau khi** xoa dong Task 1 khoi system shared. Cap nhat 4 snapshot = maintenance. Marker: Task 2 khong chua literal figure-ban moi.
- Non-functional: Bump `GUIDE_SCHEMA_VERSION` → `'2026-08-16-v1'` **truoc** bump framework trong cung PR. Khong bump collocation. Khong invalidate rewrite cache.

## Architecture

```text
Phase 1 rubric
    ├─ guide Task 1 system (inject buildGenerationRules) + matrix no-figures
    ├─ grading TASK_1_FEEDBACK_GUIDANCE split (a)/(c)
    └─ rewrite
         ├─ isTask1 ? Task1Limits + preserve-data exception
         └─ Task2 system: no Task 1 overview lines
STRUCTURE_ISSUE_CODES += overview_specific_figures
eval regex += overview_specific_figures
shouldRequireExpansion: BO overall_sentence_count; khong them overview_specific_figures
```

**Landmine:** HARD LIMITS + “preserve all data/statistics” hien shared. Sua dong 290 ma khong tach `isTask1` → gay 4 byte-identity test. Thu tu: tach truoc, cap nhat snapshot (mat dong Task 1), roi moi them figure-ban vao nhanh Task 1.

## Related Code Files

- Modify: `apps/api/src/writing-questions/writing-guide-task1-system-prompt.ts`
- Modify: `apps/api/src/writing-questions/writing-guide-prompt-builder.test.ts`
- Modify: `packages/contracts/src/writing-question-contracts.ts` (GUIDE bump + comment 1-2 features → 2-3 features, no figures)
- Modify: `apps/api/src/grading/grading-prompt-builder.ts`
- Modify: `apps/api/src/grading/grading-prompt-builder.test.ts`
- Modify: `apps/api/src/grading/grading-rewrite-prompt-builder.ts`
- Modify: `apps/api/src/grading/grading-rewrite-prompt-builder.test.ts`
- Modify: `apps/api/src/grading/grading-rewrite-prompt-builder.task2-prompt-snapshot.json` — chi xoa dong Task 1 shared
- Modify: `apps/api/src/grading-evals/call-writing-framework-surface.ts` (regex issue codes)
- Modify: `apps/api/src/grading/grading-generated-rewrite-response.test.ts` (Task 1 `enforceFramework` + overview so)

Khong sua: framework.ts, validator, sample-essay-prompt-builder, FE. `satisfies WritingStructureIssueCode[]` tren STRUCTURE_ISSUE_CODES.

## Implementation Steps

1. **TACH truoc:** `grading-rewrite-prompt-builder.ts` — `preserve all data` + HARD LIMITS Task 1 chi trong nhanh `isTask1`. Task 2 system khong con `overview exactly 2`. Cap nhat 4 snapshot. Chay snapshot tests — phai xanh truoc buoc 2.
2. Task 1 rewrite: 2-3 cau; no-figures; “overview: generalize student numerals; body: keep source figures”. Exception **thang** “preserve every relevant source fact from the visual” cho overview. Them `overview_specific_figures` vao `STRUCTURE_ISSUE_CODES` + eval regex. Bo `overall_sentence_count` khoi expand `:71`.
3. Guide system: 1 dong overviewHint “name features, never quote figures”; matrix similarities/differences; process count-words. Giu 4 visualType. Test overviewHint instruction cam so — khong dua vao essay rubric de day hint.
4. Bump `GUIDE_SCHEMA_VERSION` → `'2026-08-16-v1'` **truoc** framework bump. Comment schema t1-overview: 2-3 features, no figures.
5. Grading: rewrite sweep (a)/(c). Coach override Band 6/5. Update assert `grading-prompt-builder.test.ts:207` — (a) khong con “supported by data” theo nghia overview.
6. Tests:
   - Guide system mentions no-figures + similarities/differences; van 4 visualType.
   - Task 1 rewrite match figure-ban; parse `enforceFramework` overview co so → `overview_specific_figures`; Task 2 `doesNotMatch` literal moi; 4 snapshot = new expected bytes.
   - `extractStructureIssueCodes` tu reason-string `framework invalid: overview_specific_figures`.
   - Grading: (a) khong require numerals; (c) body data; khong INCOMPLETE_OVERVIEW vi thieu digit.
7. Chay `pnpm --filter @writebuddy/api test -- writing-guide-prompt-builder grading-prompt-builder grading-rewrite-prompt-builder grading-generated-rewrite-response call-writing-framework-surface` + contracts GUIDE version.
8. Operator: prewarm **dev DB** (`pnpm --filter @writebuddy/api prewarm:learning-content --apply`) truoc demo. CLI **throw** khi `NODE_ENV=production` — khong prewarm prod. First live GET tra phi.

## Success Criteria

- [x] Guide hint cam so; process khong bat digit stages
- [x] Grading (a) khong doi so trong overview; (c) body
- [x] Rewrite Task 1 strip/generalize overview figures; Task 2 snapshot xanh
- [x] GUIDE `'2026-08-16-v1'` — GET guide lazy regen
- [x] Rewrite cache cu khong bi xoa
- [x] Focused tests xanh

## Risk Assessment

- Snapshot drift: tach thieu 1 dong Task 1. Signal: 4 test fail. Response: diff snapshot, chi drop Task 1 lines.
- Shared `preserve all data` + visual-preserve con o Task 1 → model nhet 54% lai hoac 500 sau 1 repair. Signal: rewrite overview van `%` hoac generation fail. Response: exception thang visual; test enforceFramework.
- Sweep (a) sua nhe, taxonomy `INCOMPLETE_OVERVIEW` van neo Band 6 figures/data. Signal: false flag. Response: coach override; assert prompt; khong doi descriptorAnchor.
- GUIDE bump regen Task 2 + sample sourceHash cascade. Signal: 2 lan gen / quota. Response: 1 PR, guide truoc sample, khong deploy phase 1 le.
- Prewarm khong chay prod. Signal: first GET cham. Response: chap nhan; prewarm dev; khong them job prod.

## Security Considerations

Khong doi public contract shape. Khong log essay content moi. Snapshot file khong chua secret.
