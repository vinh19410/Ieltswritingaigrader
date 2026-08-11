---
phase: 1
title: "Diagnose Task 2 rewrite failure modes"
status: pending
priority: P1
effort: "0.5-1d"
dependencies: []
---

# Phase 1: Diagnose Task 2 rewrite failure modes

## Overview

Chứng minh (hoặc bác) giả thuyết Task 2 rewrite fail nhiều hơn Task 1, ranking theo `failureCode` và structure issue codes, trước khi đổi gate/prompt. Không ship product fix lớn ở phase này trừ bug mapper đã chứng minh bằng unit (có thể note, fix ở Phase 2).

## Requirements

- Functional: bảng baseline `grading_rewrite` fail/success theo task (Task 1 vs Task 2).
- Functional: top `failureCode` và, với `framework_structure`, top codes trong `error` (`word_over_max`, `body_sentence_count`, `word_under_min`, `introduction_sentence_count`, …).
- Functional: so sánh initial vs repair conversion (repair có cứu được bao nhiêu %).
- Non-functional: chỉ đọc logs/DB; không đổi schema production; script one-off hoặc query ad-hoc OK.
- Non-functional: unit repro cho repair mapper reason-string (ghi evidence; implementation Phase 2).

## Architecture

```
ai_usage_logs (type=grading_rewrite, success, failureCode, error, referenceId)
    join essays._id = referenceId → essays.task
→ aggregate: task × failureCode × (parsed structure codes)
```

Note: log **không** có field `task` — bắt buộc join essay.

Repair path tension (đã đọc code):
- `parseGeneratedRewriteResponse` → reason: `Rewrite response framework invalid: word_over_max,body_sentence_count`
- `describeWritingStructureRepairs(issues)` switch bare codes → default generic
- User CRITICAL REPAIR vẫn có raw codes + expand regex, nhưng system Repair requirements framework có thể generic

## Related Code Files

- Read: `apps/api/src/grading/grading-generated-rewrite-response.ts`
- Read: `apps/api/src/grading/grading-rewrite-generation.ts`
- Read: `apps/api/src/grading/grading-rewrite-prompt-builder.ts` (`classifyRepairIssues`, `describeWritingStructureRepairs` usage)
- Read: `apps/api/src/ielts-writing-framework/ielts-writing-framework.ts` (`describeWritingStructureRepairs`)
- Read: `apps/api/src/ielts-writing-framework/ielts-writing-structure-validator.ts`
- Read: `apps/api/src/ai-usage-log/*`
- Create (optional): `plans/.../reports/diagnose-task2-rewrite-failure-baseline.md` hoặc script under `apps/api/scripts/` nếu cần lặp

## Implementation Steps

1. Query/sample `ai_usage_logs` where `type = 'grading_rewrite'` (dev hoặc staging; prod read-only nếu có quyền ops).
2. Join `referenceId` → `essays.task`; group by task + success + failureCode.
3. Parse `error` field for structure codes; rank top modes Task 2.
4. Measure repair conversion: attempts with `attemptKind=repair` that become success vs still fail.
5. Unit/repro: call `describeWritingStructureRepairs` with real reason string from parser → document mismatch.
6. Optional: 3–5 live Task 2 rewrite smoke; capture failureCode/reason.
7. Write short baseline report into plan `reports/` with stop-rule decision for Phase 2.

## Success Criteria

- [ ] Baseline table exists: Task1 vs Task2 success rate + failureCode breakdown.
- [ ] Top Task 2 mode identified (framework_structure subcode / collocation / timeout / other).
- [ ] Repair mapper mismatch confirmed or disproved with unit-level evidence.
- [ ] Phase 2 fix order recorded (mapper → prompt → collocation → gate soften → extra repair).

## Risk Assessment

- **Sparse logs / no prod access:** signal = empty aggregation. Response: minimum Phase 1 (1–2h code path + unit mapper) rồi default stack Phase 2 (mapper + prompt recenter).
- **Wrong join (ObjectId vs string):** signal = zero Task2 rows. Response: verify `referenceId` type in log schema before trusting rates.
