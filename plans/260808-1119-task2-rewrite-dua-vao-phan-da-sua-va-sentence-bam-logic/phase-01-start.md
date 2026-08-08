---
phase: 1
title: "Rewrite bài luận dựa vào phần đã sửa"
status: pending
priority: P1
effort: "2-3h"
dependencies: []
---

# Phase 1: Rewrite bài luận dựa vào phần đã sửa

## Overview
Bài viết lại (full essay rewrite) của Task 2 phải hiện thực đúng các bản sửa câu (`sentenceCorrections[].rewrite`) và các chuỗi logic đề xuất (`logicAnalysis[].recommendedLogic`) đã sinh ở bước chấm điểm — thay vì sửa độc lập, tách rời với bảng feedback học viên nhìn thấy. Ghép nối theo mức **"bám nội dung, linh hoạt câu chữ"** (đã chốt ở brainstorm).

## Requirements
- Functional: khi `grading` có `sentenceCorrections` và/hoặc `logicAnalysis`, prompt viết lại phải yêu cầu bài mẫu **hiện thực substance** của các bản sửa câu và **đi theo** các chuỗi `recommendedLogic`; được tự do diễn đạt lại cho khớp mạch bài và giới hạn cấu trúc.
- Functional: chỉ áp dụng cho Task 2 (Task 1 không có 2 field này → prompt giữ nguyên).
- Non-functional: **suy biến an toàn** — grading cũ/legacy hoặc Task 1 thiếu field → hành vi rewrite y hệt hiện tại, không lỗi, không thêm chỉ dẫn thừa.
- Non-functional: không thêm lệnh gọi LLM; không đổi schema/contracts; giữ mọi ràng buộc cứng của rewrite (250–300 từ, 4 đoạn, cao hơn ~1 band, giữ position/ideas/examples).
- Non-functional: không phá vỡ chữ ký hàm cũ — chèn dữ liệu mới qua tham số `context` (param thứ 3, optional).

## Architecture
Luồng dữ liệu hiện tại (đã xác minh):
- `grading.service.ts:216-217` persist `logicAnalysis` + `sentenceCorrections` vào collection `grading_results`.
- `grading-rewrite.service.ts:73` đã đọc toàn bộ `grading` doc trước khi sinh rewrite → **dữ liệu đã có sẵn tại chỗ**, chỉ cần nối dây xuống prompt builder.

Chuỗi truyền tham số:
```
grading-rewrite.service.ts  (đọc grading.sentenceCorrections + grading.logicAnalysis từ DB)
   → generateValidatedGradingRewrite(options)          [grading-rewrite-generation.ts]
   → buildFullEssayRewritePrompt(essay, bands, context) [grading-rewrite-prompt-builder.ts]
```

Hình dạng dữ liệu truyền xuống (chỉ đọc, không đổi schema — dùng lại type `SentenceCorrection`, `LogicAnalysisItem` từ `@writebuddy/contracts`):
- `sentenceCorrections?: Array<{ original; problem; criterion; rewrite }>`
- `logicAnalysis?: Array<{ currentLogic; problem; recommendedLogic }>`

## Related Code Files
- Modify: `apps/api/src/grading/grading-rewrite-prompt-builder.ts` — mở rộng `context` của `buildFullEssayRewritePrompt` nhận `sentenceCorrections?` + `logicAnalysis?`; thêm block chỉ dẫn Task 2 "bám nội dung, linh hoạt câu chữ" (chỉ khi mảng không rỗng).
- Modify: `apps/api/src/grading/grading-rewrite-generation.ts` — nhận 2 tham số mới trong `options`, forward vào `buildFullEssayRewritePrompt` ở cả attempt đầu lẫn repair.
- Modify: `apps/api/src/grading/grading-rewrite.service.ts` — đọc `grading.sentenceCorrections` / `grading.logicAnalysis` từ doc đã fetch, truyền xuống `generateValidatedGradingRewrite`.
- Modify (test): `apps/api/src/grading/grading-rewrite.service.test.ts` — thêm case: prompt chứa chỉ dẫn ghép nối khi có dữ liệu; **không** chứa khi mảng rỗng/undefined; Task 1 không bị ảnh hưởng.

## Implementation Steps
1. Trong `grading-rewrite-prompt-builder.ts`: mở rộng type `context` thêm `sentenceCorrections?: SentenceCorrection[]` và `logicAnalysis?: LogicAnalysisItem[]` (import type từ `@writebuddy/contracts`).
2. Viết helper dựng block chỉ dẫn Task 2 (chỉ khi `!isTask1` và có ít nhất 1 phần tử), nội dung cốt lõi:
   - "The rewrite MUST realize the substance of these already-diagnosed sentence corrections and follow these recommended reasoning chains. You may rephrase them to fit paragraph flow and the 250–300 word / one-band-higher constraints — do not copy verbatim, do not contradict them, do not re-diagnose."
   - Liệt kê từng `recommendedLogic` (chuỗi keyword) và từng cặp `original → rewrite` làm tham chiếu.
   - Nhấn mạnh vẫn tuân thủ ràng buộc cấu trúc/độ dài/giữ nguyên position đã có.
3. Chèn block sau khối `TASK_2_BODY_FRAMEWORK`, trước "Canonical generation framework", **chỉ nhánh Task 2**.
4. `grading-rewrite-generation.ts`: thêm `sentenceCorrections?` + `logicAnalysis?` vào `options` của `generateValidatedGradingRewrite`; truyền vào `buildFullEssayRewritePrompt(...)` ở trong `callModel`.
5. `grading-rewrite.service.ts`: từ `grading` doc đã fetch, trích `grading.sentenceCorrections` / `grading.logicAnalysis` (guard `Array.isArray`), truyền vào `generateValidatedGradingRewrite({...})`.
6. Thêm/cập nhật test builder + chạy test file grading.

## Success Criteria
- [ ] `buildFullEssayRewritePrompt` với `context` chứa `sentenceCorrections`/`logicAnalysis` (Task 2) → `system` (hoặc `user`) chứa chỉ dẫn ghép nối + liệt kê `recommendedLogic` và cặp original→rewrite.
- [ ] Gọi không có 2 field (như test cũ, 2 tham số) → prompt **không** chứa chỉ dẫn mới (không regression).
- [ ] Task 1 → không bao giờ chèn block này.
- [ ] `grading-rewrite.service.ts` truyền dữ liệu từ DB xuống; grading legacy thiếu field vẫn sinh rewrite bình thường.
- [ ] `pnpm --filter @writebuddy/api test` (các file grading-rewrite*) xanh; `pnpm run typecheck` xanh.

## Risk Assessment
- **Rủi ro:** chỉ dẫn ghép nối xung đột với ràng buộc 250–300 từ / cao hơn 1 band khiến tăng lỗi validation/repair của rewrite.
  - Tín hiệu: tỉ lệ `validationOutcome != valid` hoặc `RewriteWallBudgetExceededError` tăng trong `ai_usage_log` (type `grading_rewrite`).
  - Phản ứng đã định: giữ mức "bám nội dung, linh hoạt" (KHÔNG verbatim) đã chọn để giảm xung đột; nếu vẫn tăng → hạ xuống "tham chiếu mềm" (chỉ liệt kê, bỏ chữ "MUST"). Không cần replan.
- **Rủi ro:** rewrite được cache → thay đổi chỉ ảnh hưởng bài sinh mới.
  - Tín hiệu: bài cũ vẫn hiện rewrite kiểu cũ (đúng như thiết kế cache).
  - Phản ứng: chấp nhận; không invalidate cache hàng loạt (ngoài scope).
- **Rủi ro:** grading doc quá dài đẩy prompt lớn.
  - Tín hiệu: `promptTokens` tăng đáng kể.
  - Phản ứng: `sentenceCorrections` đã cap ≤ 8, `logicAnalysis` 3–5 → kích thước bị chặn tự nhiên; không xử lý thêm.
