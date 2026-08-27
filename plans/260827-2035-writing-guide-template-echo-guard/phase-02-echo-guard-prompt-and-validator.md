---
phase: 2
title: "Anti-echo prompt + template_echo validator + repair"
status: todo
priority: P1
effort: "6h"
dependencies: [phase-01]
---

# Phase 2: Anti-echo prompt + template_echo validator + repair

## Overview

Hai lớp phòng thủ cùng deploy một commit: (A) system prompt Task 2 không còn giá trị ví dụ đáng copy + thêm quy tắc cấm echo; (B) validator issue code `template_echo` đặt trong **shared parse path** để cả output mới lẫn cache cũ đều bị soi ở read-gate; kèm repair instruction cụ thể.

## Requirements

- Functional: mọi guide trả verbatim echo của ví dụ template bị từ chối ở parse layer → repair attempt → nếu vẫn echo thì throw (không persist).
- Functional: cache đang echo (như câu hỏi `6a16a00148e1713b2ca3780c`) bị `isCachedWritingGuideCurrent` coi là stale → lazy-regen ở lần đọc kế.
- Non-functional: không đụng contract/response shape public; Task 1 prompt không đổi.

## Architecture

Detection hoạt động ở **parse path chia sẻ** (`parseGeneratedWritingGuide` — cùng đường `isCachedWritingGuideCurrent` dùng khi read-gate), KHÔNG đặt theo kiểu check ngôn ngữ hiện nay vốn chỉ chạy generate-path. Đặt nhầm layer = cache cũ tồn dị vô hạn — đây là failure mode số 1 cần test chặn.

Thuật toán exact-match chuẩn hóa (normalize: trim, collapse whitespace, lowercase, bỏ dấu câu cuối):

```
echo nếu:
  - bất kỳ chuỗi nào trong TASK2_TEMPLATE_CHAIN_STRINGS xuất hiện nguyên văn trong chains, HOẶC
  - ≥ 2 chuỗi phân biệt trong TASK2_TEMPLATE_HINT_STRINGS match chính xác một teacher-hint field.
```

Không fuzzy similarity. Guide 80c thật fail vì hàng chục field verbatim; body2 rephrase nhẹ vẫn bị bắt nhờ các field khác.

## Related Code Files

- Modify: `apps/api/src/writing-questions/writing-guide-prompt-builder.ts`
  - Ví dụ JSON dùng value trung tính mô tả vị trí (vd bracket descriptor "(viết nội dung thật theo đề này)") thay placeholder đời thường; neutral token mới trở thành anchor set mới.
  - Thêm rule tường minh: mỗi field tiếng Việt phải nói chủ đề cụ thể CỦA ĐỀ NÀY; cấm tái sử dụng mọi chuỗi từ ví dụ; chains phải suy ra từ đề.
  - Thêm case `template_echo` vào `GUIDE_REPAIR_CODES` + `guideRepairFor`: "bạn đã chép giá trị từ ví dụ JSON — viết lại MỌI field nói về nội dung cụ thể của đề này".
- Modify: `apps/api/src/writing-questions/writing-guide-model-output.ts` — hàm detect echo + gọi trong parse path; refer constants từ Phase 1 module.
- Tests: `writing-guide-prompt-builder.test.ts`, `writing-guide-model-output.test.ts`, `writing-guide.service.test.ts`

## Implementation Steps

1. Viết detector thuần + unit test riêng: verbatim multi-field fail; single field match pass (FP guard); chain-string đơn fail; guide topic-specific tốt pass.
2. Gắn detector vào parse path chia sẻ; test service-level: cached doc chứa echo → `isFreshGuide` false → regen path chạy.
3. Cập nhật prompt builder: neutral values + anti-echo rules + repair instruction; cập nhật prompt-builder tests (asserts exact text sẽ vỡ — sửa đồng bộ).
4. Doc-comment cho `GUIDE_SCHEMA_VERSION` khớp thực tế mới (nếu chưa làm ở Phase 1).
5. Full suite `pnpm --filter @writebuddy/api test` + `pnpm run typecheck`.

## Success Criteria

- [ ] Detector layering đúng: test chứng minh cached-echo bị read-gate invalidate.
- [ ] Verbatim echo không thể persist (test đỏ→xanh).
- [ ] Single-coincidence match không gây false reject (test có chủ đích).
- [ ] Suite + typecheck green; Task 1 pipeline untouched.

## Risk Assessment

- **Deploy lệch lớp / thiếu A**: nếu chỉ B, repair loop render lại prompt chứa ví dụ → echo tái diễn → throw → user gặp lỗi thay vì guide xấu. Giảm thiểu: một PR duy nhất gồm cả A+B; theo dõi tỷ lệ failed prewarm ngay sau deploy (Phase 3).
- **False positive trên guide ngắn hợp lệ**: ngưỡng ≥2 field phân biệt + chain-only-exact đã thiết kế chống FP; test single-match pass bắt buộc.
- **Prompt churn lớn**: builders tests assert text chi tiết → chấp nhận sửa asserts đồng bộ trong cùng PR.
