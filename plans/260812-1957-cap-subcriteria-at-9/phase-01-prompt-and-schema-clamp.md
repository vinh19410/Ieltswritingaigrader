---
phase: 1
title: "Prompt + Schema clamp"
status: completed
priority: P2
effort: "30m"
dependencies: []
---

# Phase 1: Prompt + Schema clamp

## Overview

Sửa thang chấm subCriteria từ 0-10 → 0-9 tại nguồn: prompt (LLM instruction) và schema (contract validate). Schema dùng `preprocess` để backward-compatible với record cũ.

## Requirements

- Prompt hướng dẫn LLM chấm subCriteria integer 0-9 (nhất quán với band cha 4-9).
- Schema `subCriteriaSchema` chấp nhận input số > 9 khi parse (clamp về 9), nhưng contract là 0-9.

## Related Code Files

Modify:
- `apps/api/src/grading/grading-prompt-builder.ts`
- `packages/contracts/src/grading-contracts.ts`

## Implementation Steps

### 1. `apps/api/src/grading/grading-prompt-builder.ts`

Đổi 3 chỗ:

- **Line 181** (`formatSubCriteriaExample`):
  ```ts
  .map((key) => `"${key}": <integer 0-9>`)
  ```

- **Line 330** (sub-criteria keys block):
  ```
  Score each sub-criterion on an integer 0-9 scale.
  ```

- **Line 350** (JSON schema description):
  ```
  - subCriteria: object with keys listed below and integer scores 0-9 assessing specific sub-dimensions of this criterion
  ```

### 2. `packages/contracts/src/grading-contracts.ts`

Đổi `subCriteriaSchema` (line 81) từ:

```ts
export const subCriteriaSchema = z.record(z.string(), z.number().min(0).max(10))
```

Thành:

```ts
export const subCriteriaSchema = z.record(
  z.string(),
  z.preprocess(
    (v) => (typeof v === 'number' && v > 9 ? 9 : v),
    z.number().min(0).max(9),
  ),
)
```

Lý do `preprocess`: submission lịch sử đã lưu subCriteria = 10 sẽ được clamp về 9 khi parse, tránh Zod throw làm vỡ trang chi tiết bài chấm cũ.

## Success Criteria

- [ ] `grep -n "0-10" apps/api/src/grading/grading-prompt-builder.ts` không còn kết quả ở khối subCriteria.
- [ ] `subCriteriaSchema.parse({ wordCount: 10 })` trả về `{ wordCount: 9 }` (không throw).
- [ ] `subCriteriaSchema.parse({ wordCount: 8 })` trả về `{ wordCount: 8 }`.
- [ ] `subCriteriaSchema.parse({ wordCount: -1 })` throw (min vẫn = 0).
- [ ] Type `SubCriteria` không đổi shape (vẫn là `Record<string, number>`).

## Risk Assessment

- **Preprocess che input sai từ LLM tương lai**: chấp nhận đánh đổi — mục tiêu là user-facing không bao giờ thấy > 9. Nếu cần alert LLM output out-of-range, log warning trong grading service (out of scope phase này).
- **Assumption**: subCriteria value là `number` primitive khi persist. Nếu MongoDB lưu dạng `Decimal128` hoặc string, preprocess không match — signal: parse test cũ đỏ. Response: đổi preprocess coerce về Number trước compare.
