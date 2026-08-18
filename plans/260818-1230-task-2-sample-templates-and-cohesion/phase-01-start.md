---
phase: 1
title: "Selector and template roles"
status: pending
priority: P1
effort: "3h"
dependencies: []
---

# Phase 1: Selector and template roles

## Overview

Module thuần TypeScript: `type` + prompt → template ID + role Body 1/2 + flag counter + ideas/body. Không đụng prompt/cache. Test lock toàn bộ `TASK2_ESSAY_TYPES` + keyword thắng mistag.

## Context Links

- Canonical PDF: `raw-data/Template_WT2_.md`
- Types: `packages/contracts/src/grading-contracts.ts` (`TASK2_ESSAY_TYPES`)
- Research: `plans/reports/researcher-02-task2-sample-templates-cohesion.md` §1–2
- Kongming: sample-only; default one-sided; outweigh ≠ §7

## Requirements

- Functional: selector deterministic, không random.
- Functional: keyword `discuss both` / `outweigh` / `to what extent` thắng `type` mistag khi rule dưới nói vậy.
- Non-functional: 0 I/O, 0 AI. File mới kebab-case.

## Architecture

```
selectTask2SampleTemplate(type, prompt) → Task2SampleTemplatePlan
  templateId
  body1Role / body2Role
  usesCounterArgument
  ideasPerBody        // 1 chỉ §6 one-sided; còn lại 2
  requiredCohesionFns // subset của 5 function; luôn gồm reference
```

Keyword (normalize lower):

| Token | Regex gợi ý |
|-------|-------------|
| BOTH | `\bdiscuss both\b` / `\bboth (views\|sides)\b` |
| EXTENT | `\bto what extent\b` |
| OUTWEIGH | `\boutweigh\b` |
| CAUSE | `\bcause[s]?\b` / `\breason[s]?\b` — **trừ** cụm `give reasons` / `reasons for your answer` |
| EFFECT | `\beffect[s]?\b` / `\bconsequence[s]?\b` / `\bimpact[s]?\b` |
| PROBLEM | `\bproblem[s]?\b` / `\bissue[s]?\b` |
| SOLUTION | `\bsolution[s]?\b` / `\bmeasure[s]?\b` |

Quyết định họ (thứ tự):

Normalize `type` bằng `normalizeWritingQuestionType` trước khi so.

1. `type === 'report'` → `report-generic`. `BOTH` **không** đè report.
2. BOTH **hoặc** `type === 'discussion'` → `discuss-both`. Body1=`other-view`, Body2=`favored-view`.
3. `type` ∈ AD family {`advantages and disadvantages`,`advantages`} **hoặc** (OUTWEIGH **và** type ∈ AD family / câu `advantages … outweigh … disadvantages`) → `advantages-disadvantages`. OUTWEIGH: lighter/heavier. Không: advantages/disadvantages.
4. `type === 'problem-solution'` **hoặc** (`type` ∈ {`problem-solution`,`causes, problems and solutions`,`two-part question`} ∧ PROBLEM ∧ SOLUTION ∧ ¬CAUSE) → `problem-solution`.
5. `type` ∈ {`causes, problems and solutions`,`two-part question`}: CAUSE∧SOLUTION → `cause-solution`; PROBLEM∧SOLUTION → `problem-solution`; CAUSE∧EFFECT∧¬SOLUTION → `cause-effect`; else `two-part-generic`.
6. Còn lại (`agree or disagree` / `opinion` / `positive or negative development`): EXTENT → `agree-disagree-balanced`; else `agree-disagree-one-sided`.

`requiredCohesionFns` (luôn ≥3): `reference` + `additive` + (`concession`+`contrast` nếu discuss/balanced **else** `result`). One-sided / report / generic: **cấm** bắt `concession`/`contrast`.

SYSTEM chỉ nhận enum (`templateId`, role id, fn id). Không nhét câu keyword vào system.

## Related Code Files

- Create: `apps/api/src/writing-questions/task2-sample-template-selector.ts`
- Create: `apps/api/src/writing-questions/task2-sample-template-selector.test.ts`
- Modify: none

## Implementation Steps

1. Export types + `selectTask2SampleTemplate`.
2. Table-driven tests: mỗi `TASK2_ESSAY_TYPES` ≥1 case; `discuss both` trên `opinion`; `to what extent` trên `agree or disagree`; `outweigh` trên AD; cause+effect two-part; `report`; **opinion + "Give reasons for your answer"** → vẫn one-sided; **opinion + problem/solution + to what extent** → balanced, không problem-solution; type `Agree-or-Disagree` sau normalize.
3. Chạy `pnpm --filter @writebuddy/api test -- task2-sample-template-selector`.

## Todo

- [ ] Module selector + types
- [ ] Tests table-driven + keyword thắng type
- [ ] Test xanh

## Success Criteria

- [ ] 10 type có output ổn định
- [ ] `usesCounterArgument===true` chỉ discuss-both / balanced
- [ ] `ideasPerBody===1` chỉ one-sided
- [ ] 0 import từ guide/framework

## Risk Assessment

| Risk | Signal | Response |
|------|--------|----------|
| Regex mistag "the reason is" trên opinion | Test fail / sample lệch role | Thu hẹp CAUSE chỉ khi type two-part/causes* |
| `report` xuất hiện trên T2 thật | Audit DB lúc cook | Giữ generic; không bịa thesis |

Không bump version ở phase này.
