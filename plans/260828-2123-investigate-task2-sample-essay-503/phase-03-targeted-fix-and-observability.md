---
title: "Phase 3: Targeted fix & observability"
status: done
priority: P1
effort: "~3-4h"
dependencies: [2]
---

# Phase 3: Targeted fix & observability

## Overview

Sửa đúng root cause đã xác nhận ở phase 2 theo bảng quyết định dưới đây, đồng thời vá điểm mù quan sát: controller chỉ log một dòng message. Giữ nguyên contract public (body 503/200, schema contracts).

## Requirements

- Fix phải bám đúng nguyên nhân đã chứng minh — không "hardening tràn lan" theo phỏng đoán (rule review-audit: threat model thật trước khi widen).
- Không bump framework version trừ khi fix về bản chất yêu cầu cache mới.
- Behavior mới (nếu có, ví dụ stale-serve) phải là behavior thật, có test — không fake fallback.

## Related Code Files

- Modify (tùy root cause): `apps/api/src/writing-questions/sample-essay-prompt-builder.ts` / `task2-sample-template-selector.ts` / `validated-writing-generation.ts` / `sample-essay-framework.service.ts`
- Modify: `apps/api/src/writing-questions/writing-questions.controller.ts` (logging)
- Test: file `.test.ts` cùng thư mục tương ứng

## Implementation Steps

1. **Fix theo bảng quyết định:**
   - **H1 — validator task2 loại hệ thống output tốt:** nới đúng ràng buộc gây fail (ví dụ cohesion requirement thành advisory, hoặc thêm attempt repair thứ 2 riêng cho task2 với hướng dẫn cụ thể theo issue code), hoặc thu hẹp requirement về mức đạt được ổn định. Ưu tiên sửa validator/prompt thay vì nuốt lỗi.
   - **H2 — dây chuyền echo-gate:** khi guide bị invalidate + regen, xử lý đồng bộ cache phụ thuộc (đánh dấu essay stale theo guide mới là đúng — nhưng anchor validation phải chấp nhận guide mới); nếu CAS race (`Question source changed during generation`) là thủ phạm: retry persist CAS 1 lần hoặc bỏ CAS cho on-demand path.
   - **H3 — template selector throw với type đề không khớp:** selector phải luôn trả về 1 template hợp lệ (fallback an toàn), không throw.
2. **Observability (làm bất kể root cause):** thay `console.error` một dòng ở `writing-questions.controller.ts:97` bằng `Logger.error` với stack + chuỗi `error.cause` (provider error gốc từ `ValidatedWritingGenerationError`), kèm `questionId`. Contract 503 giữ nguyên.
3. **Chữa cache 2 câu hỏi:** sau khi fix live, regenerate sample essay cho `...80c` và `...804` (admin regenerate button hoặc prewarm cục bộ trỏ dev không đủ — cần chạy trên prod bằng way an toàn: truy cập endpoint public lần 1 sau fix là đủ vì lazy regen).
4. Áp dụng fix tương đương cho `writing-guide` controller nếu cùng pattern log-mù tồn tại (kiểm tra `writing-questions.controller.ts` các catch khác) — chỉ đổi logging, không đổi behavior.

## Todo

- [x] Fix root cause theo bảng quyết định (H1/H2/H3 đã chọn ở phase 2)
- [x] Controller logging: Logger + stack + cause chain
- [x] Unit test tái hiện root cause → pass sau fix (regression lock)
- [x] Sweep các catch-all khác trong writing-questions controller cùng pattern log-mù

## Success Criteria

- [x] Reproduce path (phase 2) giờ generation thành công trên dev.
- [x] Log lỗi khi fail có stack + cause gốc đọc được ngay.
- [x] Contract response không đổi (diff schema = 0).

## Risk Assessment

- Fix H1 nới validator quá tay → essay kém chất lượng lọt qua: mitigated bằng cách chỉ nới đúng ràng buộc chứng minh gây fail, giữ các floor còn lại, có test fixture cho output dạng tốt.
- Prod vẫn fail sau fix vì nguyên nhân thứ hai chồng lớp: quay lại phase 2 với log mới (giờ đã có stack) — vòng fix ngắn.
