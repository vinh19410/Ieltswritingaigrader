---
phase: 1
title: "Extract shared Task 2 template constants"
status: completed
priority: P1
effort: "2h"
dependencies: []
---

# Phase 1: Extract shared Task 2 template constants

## Overview

Pure refactor: kéo toàn bộ chuỗi placeholder/phép ví dụ nhúng trong system prompt Task 2 ra một constants module dùng chung, để Phase 2 dùng chính các chuỗi này làm anchor cho echo detection. Không đổi hành vi — rendered prompt phải byte-identical.

## Requirements

- Functional: string literals ở `buildTask2System()` được tham chiếu từ module constants thay vì inline.
- Non-functional: zero diff trên rendered system prompt (test assert exact text hiện hữu phải vẫn pass không sửa).

## Architecture

Một module mới export 2 nhóm chuỗi:

1. `TASK2_TEMPLATE_HINT_STRINGS` — các giá trị placeholder tiếng Việt verbatim trong ví dụ JSON: `"Đổi đề bằng 1 câu"`, `"Nêu lập trường rõ trong 1 câu."`, `"Nêu ý chính của đoạn bằng giọng formal."`, `"Nêu luận điểm chính bằng 1 cụm."`, `"Giải thích vì sao ý này đúng."`, `"Gợi 1 ví dụ học thuật ngắn."`, `"Nêu hệ quả logic của ý."`, `"Tóm 2 ý chính đã bàn."`, `"Khẳng định lại lập trường."`
2. `TASK2_TEMPLATE_CHAIN_STRINGS` — các bước của chain ví dụ cụ thể: `"Noise levels rise sharply"`, `"Concentration becomes difficult"`, `"Readers lose focus"`. Chuỗi generic 1 ký tự (`"X"`, `"Y"`, `"Z"` trong chain thứ hai) **phải loại** — exact-match anchor vô nghĩa và dễ FP.

Cả doc-comment của module phải nói rõ mục đích kép: prompt render source-of-truth + echo-detection anchor registry. Từ Phase 2, hai vai trò này **tách thành hai export rời**: `TASK2_TEMPLATE_EXAMPLE_VALUES` (giá trị trung tính mới, render) và `TASK2_TEMPLATE_LEGACY_ECHO_ANCHORS` (chuỗi placeholder/chain hiện tại, giữ lại vĩnh viễn chỉ để detect cache echo đã tồn tại) — Phase 1 extract đúng chuỗi hiện tại; việc tách export và hoán render value thuộc Phase 2.

## Related Code Files

- Create: `apps/api/src/writing-questions/writing-guide-task2-template-example.ts`
- Modify: `apps/api/src/writing-questions/writing-guide-prompt-builder.ts` (inline strings → tham chiếu constants)
- Read-only verify: `apps/api/src/writing-questions/writing-guide-prompt-builder.test.ts`

## Implementation Steps

1. Tạo module constants với hai mảng trên + doc-comment mục đích kép.
2. Sửa `buildTask2System` render ví dụ JSON từ constants (nội suy giữ nguyên byte-for-byte).
3. Chạy test prompt-builder hiện hữu: phải pass KHÔNG thay đổi assertion nào.
4. Ghi chú ở comment `GUIDE_SCHEMA_VERSION` trong `packages/contracts/src/writing-question-contracts.ts`: bản vá này cố tình KHÔNG bump version vì read-time gate (Phase 2) chọn lọc invalidation; bump chỉ khi hợp lệ hóa hàng loạt.
## Success Criteria

- [x] Module constants tồn tại, builder tham chiếu hết (0 literal trùng lặp còn inline).
- [x] Test prompt-builder pass nguyên trạng.
- [x] `pnpm run typecheck` green.

## Risk Assessment

Rủi ro thấp nhất trong cả plan. Rủi ro duy nhất: sơ sài để sót một literal chưa extract → anchor registry thiếu chính xác. Giảm thiểu: grep sau refactor khẳng định không còn chuỗi placeholder nào inline trong builder (kể cả kiểm đối chiếu từng dòng ví dụ JSON 82–101).
