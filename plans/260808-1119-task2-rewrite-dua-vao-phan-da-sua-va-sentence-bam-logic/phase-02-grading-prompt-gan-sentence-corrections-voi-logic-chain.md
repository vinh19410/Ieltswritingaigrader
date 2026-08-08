---
phase: 2
title: "Grading prompt: sửa lỗi theo câu bám sát chuỗi lập luận"
status: pending
priority: P1
effort: "1-2h"
dependencies: []
---

# Phase 2: Grading prompt — sửa lỗi theo câu bám sát chuỗi lập luận

## Overview
Trong prompt chấm điểm Task 2, các câu sửa (`sentenceCorrections`) gắn tag **TR (Task Response)** phải **hiện thực đúng `recommendedLogic`** của chuỗi lập luận tương ứng — bảng "sửa lỗi theo câu" và bảng "phân tích chuỗi lập luận" trở nên nhất quán một mạch. Câu sửa lỗi thuần **GRA/LR/CC** (ngữ pháp, từ vựng, liên kết) **giữ nguyên** DRY boundary hiện tại (đã chốt ở brainstorm: chỉ câu tag TR).

## Requirements
- Functional: yêu cầu model sinh `logicAnalysis` **trước**, sau đó khi viết `sentenceCorrections` cho câu có vấn đề Task Response, `rewrite` phải làm rõ / hiện thực bước bridge/effect còn thiếu đúng như `recommendedLogic` của chuỗi liên quan.
- Functional: giữ nguyên ràng buộc "chọn tối đa 8 câu tác động nặng nhất, không sửa mọi câu"; giữ nguyên yêu cầu `original` verbatim + tag criterion.
- Functional: câu sửa gắn tag GRA/LR/CC (không phải TR) KHÔNG bị ép gắn chuỗi lập luận — tránh bóp méo lỗi ngữ pháp/từ vựng.
- Non-functional: chỉ sửa nội dung chuỗi chỉ dẫn trong prompt (`TASK_2_LOGIC_AND_SENTENCE_RULES`); không đổi schema, không đổi JSON output contract, không đổi Task 1.
- Non-functional: giữ tính DRY vs `errors[]` (span-level) đã có.

## Architecture
Cả `logicAnalysis` và `sentenceCorrections` sinh trong **cùng một JSON** của một lệnh gọi chấm điểm ([grading-prompt-builder.ts](../../apps/api/src/grading/grading-prompt-builder.ts), hằng `TASK_2_LOGIC_AND_SENTENCE_RULES` dòng 155-168). Vì cùng một response, model có thể tự căn chỉnh nội bộ — thay đổi thuần **prompt engineering**, không cần thêm bước hay dữ liệu.

Chỉnh sửa cốt lõi trong `TASK_2_LOGIC_AND_SENTENCE_RULES`:
1. Thêm chỉ dẫn thứ tự sinh: "Produce logicAnalysis FIRST; then write sentenceCorrections."
2. Thêm quy tắc căn chỉnh: "For any sentenceCorrection whose `criterion` is `taskResponse` (TR), its `rewrite` MUST realize the missing bridge/effect named in the matching `recommendedLogic` chain — the two tables must agree, not contradict."
3. Giữ nguyên DRY BOUNDARY vs `errors[]` và làm rõ: câu sửa GRA/LR/CC vẫn thuần ngôn ngữ, KHÔNG ép chèn logic.

## Related Code Files
- Modify: `apps/api/src/grading/grading-prompt-builder.ts` — cập nhật nội dung hằng `TASK_2_LOGIC_AND_SENTENCE_RULES` (dòng ~155-168). Không đổi `task2JsonBlocks` (schema output giữ nguyên).
- Modify (test): `apps/api/src/grading/grading-prompt-builder.test.ts` — block `describe('task 2 examiner feedback blocks')` (dòng ~142). Nếu giữ cụm chữ `DRY BOUNDARY` thì assert dòng 156 vẫn xanh; thêm assert cho chỉ dẫn căn chỉnh TR↔recommendedLogic và thứ tự "logicAnalysis first".

## Implementation Steps
1. Đọc lại hằng `TASK_2_LOGIC_AND_SENTENCE_RULES` và test dòng 142-165 để biết cụm chữ đang được assert (`DRY BOUNDARY`, `you MUST include a non-empty "logicAnalysis" array`).
2. Bổ sung vào hằng: (a) câu "Produce logicAnalysis first"; (b) quy tắc căn chỉnh cho câu tag TR phải hiện thực `recommendedLogic`; (c) làm rõ câu GRA/LR/CC giữ nguyên, không ép logic. **Giữ nguyên** cụm chữ `DRY BOUNDARY` để không phá test cũ (hoặc cập nhật test tương ứng nếu đổi từ).
3. Thêm assertion mới trong test cho chỉ dẫn căn chỉnh + thứ tự sinh.
4. Chạy `pnpm --filter @writebuddy/api test` (grading-prompt-builder) + `typecheck`.

## Success Criteria
- [ ] `TASK_2_LOGIC_AND_SENTENCE_RULES` chứa: chỉ dẫn "logicAnalysis first", quy tắc câu tag TR hiện thực `recommendedLogic`, và làm rõ câu GRA/LR/CC không bị ép logic.
- [ ] Cụm `DRY BOUNDARY` được bảo toàn (hoặc test được cập nhật đồng bộ nếu đổi từ) → `grading-prompt-builder.test.ts` xanh.
- [ ] JSON output contract (`sentenceCorrections`, `logicAnalysis` shape) **không đổi**; Task 1 prompt không bị ảnh hưởng (test task 1 isolation vẫn xanh).
- [ ] `pnpm run typecheck` xanh.

## Risk Assessment
- **Rủi ro:** model gắn tag TR gượng ép cho câu vốn là lỗi ngữ pháp để "bám logic" → làm nhiễu bảng sửa câu.
  - Tín hiệu: review thủ công vài kết quả Task 2 thấy câu GRA bị dán TR + giải thích logic không liên quan.
  - Phản ứng đã định: chỉ dẫn nêu rõ tag criterion vẫn là "câu bị ảnh hưởng nặng nhất thực sự"; căn chỉnh logic **chỉ khi** criterion đã là TR. Nếu vẫn lệch → thêm câu cấm "do not relabel a grammar/lexis fix as TR just to attach a logic chain".
- **Rủi ro:** không có test tự động kiểm chất lượng ngữ nghĩa (chỉ kiểm chuỗi chữ trong prompt).
  - Tín hiệu: prompt đúng chữ nhưng output thực tế chưa nhất quán.
  - Phản ứng: đây là giới hạn cố hữu của prompt-only; xác nhận bằng eval thủ công 2-3 bài Task 2 sau khi ghép (ngoài phạm vi test đơn vị).
