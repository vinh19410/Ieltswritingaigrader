---
phase: 3
title: "Tests + verification"
status: completed
priority: P1
effort: "2h"
dependencies: [1, 2]
---

# Phase 3: Tests + verification

## Overview

Cập nhật tests cho contract + prompt builder + sanitizer để cover field mới `flawType`. Chạy full quality gate (typecheck + test + check). Verify backward-compat với fixture cũ.

## Requirements

- Functional: Test cover flawType ở 3 lớp (contract schema, prompt instruction, sanitizer passthrough).
- Non-functional: Existing tests không bị break (optional field).

## Architecture

Test pyramid:
1. **Contract test** — schema accept entry với/không flawType.
2. **Prompt builder test** — assert system prompt chứa flawType instruction + JSON template.
3. **Sanitizer test** — entry không có flawType vẫn pass, entry có flawType không bị strip.
4. **Frontend smoke** — typecheck pass (component render optional field đúng type).

## Related Code Files

- Modify: `packages/contracts/test/grading-generated-response-enforcement.test.ts` (fixture)
- Modify: `apps/api/src/grading/grading-prompt-builder.test.ts:142-179` (assertions)
- Modify: `apps/api/src/grading/grading-response-validation.test.ts:16,42` (fixture)
- Modify: `apps/api/src/grading/grading-rewrite.service.test.ts:172,211` (fixture — optional, chỉ nếu break)
- Modify: `apps/api/src/grading/grading-result-persistence.spec.ts:71` (fixture — optional)

## Implementation Steps

1. **Contract enforcement test** (`grading-generated-response-enforcement.test.ts`):
   - Fixture hiện tại (`:44-46`) thêm `flawType: "Slippery Slope"` vào 1 entry.
   - Thêm case: entry không có `flawType` vẫn pass (optional).

2. **Prompt builder test** (`grading-prompt-builder.test.ts:142-179`):
   - Thêm assert: `system.includes('flawType')` — instruction có nhắc field.
   - Thêm assert: `system.includes('"flawType"')` — JSON template có field.

3. **Sanitizer test** (`grading-response-validation.test.ts`):
   - Fixture chia sẻ (`:16,42`) thêm `flawType` vào 1 entry.
   - Case mới: entry không có flawType pass sanitizer (không strip, không reject).

4. **Quality gate:**
   ```bash
   pnpm run typecheck
   pnpm --filter @writebuddy/contracts test
   pnpm --filter @writebuddy/api test
   pnpm run check
   ```

5. **Visual smoke (manual):**
   - Run `pnpm run dev`, submit 1 Task 2 essay, verify render 3-cột + badge + (nếu LLM sinh) flawType tag.

6. **LLM compliance smoke (advised by kongming):**
   - Submit 1-2 real Task 2 essays qua local API.
   - Assert `flawType` non-empty cho ít nhất 50% logicAnalysis entries.
   - Nếu LLM ignore field → tune prompt (thêm examples, stronger phrasing), không sửa code.

## Success Criteria

- [x] Contract test: schema accept optional flawType
- [x] Prompt builder test: assert flawType instruction + JSON template
- [x] Sanitizer test: optional flawType passthrough
- [x] `pnpm run typecheck` pass
- [x] `pnpm --filter @writebuddy/contracts test` pass
- [x] `pnpm --filter @writebuddy/api test` pass
- [x] Visual smoke: 3-cột render đúng

## Risk Assessment

- **Risk:** Rewrite prompt builder test (`grading-prompt-builder.test.ts`) có nhiều assertion liên quan — chỉnh sai dễ cascade. **Mitigation:** Chỉ thêm assertion mới, không sửa existing. Existing assertions cho `currentLogic/problem/recommendedLogic` vẫn hold vì prompt không đổi 3 field cũ.
- **Risk:** Fixture chain break nếu entry bắt buộc flawType. **Mitigation:** field optional → fixture cũ (không field) vẫn parse. Verified.
