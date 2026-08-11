---
phase: 1
title: "Contract + API prompt — thêm flawType"
status: completed
priority: P1
effort: "3h"
dependencies: []
---

# Phase 1: Contract + API prompt — thêm flawType

## Overview

Thêm field `flawType` (optional) vào `logicAnalysisItemSchema` và cập nhật API prompt builder để LLM sinh field này cho Task 2. Backward-compatible: field optional nên existing data không bị vỡ.

## Requirements

- Functional: `logicAnalysisItemSchema` có thêm `flawType: z.string().optional()`. LLM Task 2 sinh `flawType` cho mỗi entry. Task 1 không đụng.
- Non-functional: Không breaking change. Existing grading results (không có `flawType`) vẫn pass validation.

## Architecture

`flawType` là taxonomic label cho reasoning gap (vd "Slippery Slope", "Anecdotal Evidence", "Overgeneralization", "Missing Consequence"). Hiển thị như tag trên cột Problem. Optional để:
1. Existing data trong DB (chưa có field) render không lỗi.
2. Sanitizer không reject nếu LLM thiếu field trong 1 entry.

## Related Code Files

- Modify: `packages/contracts/src/grading-contracts.ts:168-172` (logicAnalysisItemSchema)
- Modify: `apps/api/src/grading/grading-prompt-builder.ts:155-171` (TASK_2_LOGIC_AND_SENTENCE_RULES)
- Modify: `apps/api/src/grading/grading-prompt-builder.ts:254-262` (task2JsonBlocks JSON template)
- Modify: `apps/api/src/grading/grading-rewrite-prompt-builder.ts:67-78` (nếu rewrite prompt cũng cần flawType context — chỉ nếu cook xác nhận)

## Implementation Steps

1. **Contract schema** (`packages/contracts/src/grading-contracts.ts:168-172`):
   - Thêm `flawType: z.string().optional()` vào `logicAnalysisItemSchema`.
   - Comment: giải thích đây là taxonomic label (Slippery Slope, Overgeneralization, ...) để UI hiển thị tag trên cột Problem.

2. **Prompt instruction** (`apps/api/src/grading/grading-prompt-builder.ts:155-171`):
   - Trong `TASK_2_LOGIC_AND_SENTENCE_RULES`, thêm 1 bullet sau bullet "Name the reasoning gap in problem":
     > Add an English "flawType" label classifying the gap — exactly one of: "Hasty Generalization", "Slippery Slope", "False Cause", "Anecdotal Evidence", "Missing Consequence", "Unsupported Claim", "Overgeneralization", "Either/Or Fallacy". This tag drives the UI flaw badge.
   - Taxonomy giới hạn 8 loại để LLM consistent và UI tag style ổn định.

3. **JSON template** (`apps/api/src/grading/grading-prompt-builder.ts:254-262`):
   - Thêm `"flawType": "<one of the 8 taxonomy labels>"` vào example object.

4. **Sanitizer** (`apps/api/src/grading/grading-response-validation.ts`):
   - KHÔNG thêm count cap cho logicAnalysis (giữ nguyên — đã verified không có cap, intentional).
   - Optional field tự pass validation khi thiếu.

## Success Criteria

- [x] `logicAnalysisItemSchema` có `flawType: z.string().optional()`
- [x] Prompt builder sinh instruction + JSON template cho flawType
- [x] Existing test `grading-prompt-builder.test.ts` cập nhật assert flawType xuất hiện trong system prompt
- [x] `pnpm --filter @writebuddy/contracts test` pass
- [x] `pnpm --filter @writebuddy/api test` pass

## Risk Assessment

- **Risk:** Taxonomy quá hẹp — LLM ép sai label. **Mitigation:** 8 label phủ đại đa số Task 2 reasoning gaps; prompt cho phép LLM chọn "closest match". UI render tag dạng text thuần, không icon đặc thù nên flexible.
- **Risk:** Existing stored results không có flawType, UI tag vắng. **Mitigation:** UI ẩn tag khi `flawType` undefined (optional rendering). Verified safe.
