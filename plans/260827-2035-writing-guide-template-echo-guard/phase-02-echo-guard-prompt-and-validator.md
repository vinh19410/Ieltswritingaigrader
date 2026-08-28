---
phase: 2
title: "Anti-echo prompt + template_echo validator + repair"
status: completed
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

**Anchor lifecycle (red-team Critical #1):** sau Phase 2, prompt render từ `TASK2_TEMPLATE_EXAMPLE_VALUES` (giá trị trung tính mô tả vị trí), nhưng detector phải soi `TASK2_TEMPLATE_LEGACY_ECHO_ANCHORS` (placeholder + chain CŨ từ Phase 1) — vì cache echo hiện hữu (như `6a16a00148e1713b2ca3780c`) được sinh từ placeholder cũ. Nếu neutral values trở thành anchor set thay thế thì cache echo cũ không bao giờ bị invalidate → mục tiêu "tự hồi phục" sụp đổ trong khi test vẫn xanh. Bắt buộc có test: cache echo dạng 80c (placeholder cũ verbatim) phải FAIL detector sau khi prompt đã render neutral.

**Bổ sung (code-review Important):** detector còn soi THÊM chính các neutral render values (derive từ `TASK2_TEMPLATE_EXAMPLE_VALUES`, không copy tay) với luật any-single-match — bracketed meta-descriptor không thể xuất hiện trong guide hợp lệ nên 1 match = echo chắc chắn. Không có lớp này, echo của ví dụ MỚI được cache và metric `template_echo` nhìn thấy 0%. Hai family độc lập: legacy giữ ngưỡng chống FP (3-anchor/≥2-hint/kết hợp), neutral dùng any-match.

Thuật toán exact-match chuẩn hóa (normalize: trim, collapse whitespace, lowercase, bỏ dấu câu cuối) — **chỉ chạy khi `task === 'task2'`**, early-return pass cho task1 (anchor chain tiếng Anh kiểu "Noise levels rise sharply" là văn phong trend hợp lệ của Task 1):

```
match context: chỉ các field của Task 2 shape (paraphraseHint, teacher hints, chains steps)
  - chain anchor: so equality sau normalize với TỪNG phần tử chains (string[][])
  - hint anchor: containment sau normalize (anchor là chuỗi con của field text)
echo nếu:
  - MỌI chain anchor (đủ 3/3) đều match (không yêu cầu cùng một chain, không yêu cầu thứ tự), HOẶC
  - ≥ 2 field phân biệt match hint anchor, HOẶC
  - ≥ 1 phần tử chains + ≥ 1 field cùng match.
Không fuzzy similarity. KHÔNG dùng ngưỡng "1 hay 2 chain match = echo" —
chain noise là chuỗi tự nhiên của đề noise: fixture hợp lệ
writing-guide-language-check.test.ts:124 chứa 2 anchor trong chain 2 phần tử,
regen mãi vẫn ra chuỗi tương tự nên FP = vòng 503 + token burn vô hạn.
Guide echo thật copy full 3-bước chain + hàng chục hint nên hint-rule vẫn bắt đủ.
Mọi match đơn lẻ và chain 2-anchor phải PASS (FP guard bắt buộc có test).
```

**Throw-safety và placement (red-team):** detector chạy SAU khi zod validation pass, chỉ thấy string đã validated; hàm thuần, defensive với kiểu dữ liệu, không bao giờ throw — generate path (`runValidatedWritingGeneration`) không bọc try/catch quanh `validate()`, read path nuốt throw thành `false` (cache miss im lặng), nên một detector throw sẽ biến thành 503 user-facing hoặc cache miss vĩnh cửu không telemetry.

**Shared issue code:** export `WRITING_GUIDE_ECHO_ISSUE_CODE = 'template_echo'` từ module Phase 1; detector emit constant này, `GUIDE_REPAIR_CODES` + `guideRepairFor` tham chiếu cùng constant — không string trần hai nơi.

## Admin blast radius (chấp nhận có chủ đích)

`parseGeneratedWritingGuide` còn được dùng bởi admin surface: admin GET guide trả `NotFoundException` cho cache echo (`admin-question-learning-content.service.ts:87-88`), admin PATCH no-op gate + validate cũng qua detector (`:146-157`), `hasWritingGuide` flip false (`admin-writing-questions.service.ts:609`). Chấp nhận: guide echo "biến mắt" khỏi admin console là hành vi đúng (nội dung đó không được phục vụ nữa), public read-gate sẽ lazy-regen; admin PATCH dán guide viết tay hợp lệ không bị FP nhờ ngưỡng ≥2. Sweep `prewarm-learning-content` cũng regen echo cache qua cùng gate (`learning-content-prewarm.service.ts:57`) — là biến chi phí đi kèm, không phải lỗi. Thêm admin test files vào phạm vi chạy test để xác nhận không vỡ fixture.

## Related Code Files

- Create: `apps/api/src/writing-questions/writing-guide-echo-detector.ts` — detector thuần đặt module riêng (giữ `writing-guide-model-output.ts` dưới ngưỡng modularization 200 dòng của repo); anchors + shared issue code lấy từ module Phase 1.
- Modify: `apps/api/src/writing-questions/writing-guide-prompt-builder.ts`
  - Ví dụ JSON render từ `TASK2_TEMPLATE_EXAMPLE_VALUES` (neutral token mô tả vị trí, vd bracket descriptor "(viết nội dung thật theo đề này)"); placeholder cũ chuyển vào `TASK2_TEMPLATE_LEGACY_ECHO_ANCHORS` giữ lại cho detection.
  - Thêm rule tường minh: mỗi field tiếng Việt phải nói chủ đề cụ thể CỦA ĐỀ NÀY; cấm tái sử dụng mọi chuỗi từ ví dụ; chains phải suy ra từ đề.
  - `GUIDE_REPAIR_CODES` + `guideRepairFor` tham chiếu `WRITING_GUIDE_ECHO_ISSUE_CODE`: "bạn đã chép giá trị từ ví dụ JSON — viết lại MỌI field nói về nội dung cụ thể của đề này".
- Modify: `apps/api/src/writing-questions/writing-guide-model-output.ts` — gọi detector trong parse path (sau zod); detector thân nằm ở module riêng.
- Tests: `writing-guide-prompt-builder.test.ts`, `writing-guide-model-output.test.ts`, `writing-guide.service.test.ts`, `admin-question-learning-content.service.test.ts`

## Implementation Steps

1. Viết detector thuần + unit test riêng: verbatim multi-field fail (dạng 80c, placeholder cũ); single chain match pass; **partial chain 2-anchor pass** (fixture noise 2 phần tử — `writing-guide-language-check.test.ts:124`); single hint match pass; full 3-anchor chain fail; ≥2 hint fail; 1 chain + 1 hint fail; guide topic-specific tốt pass; guide task1 chứa anchor pass (task-gating); input dị hình không throw.
2. Gắn detector vào parse path chia sẻ (sau zod); test service-level: cached doc chứa echo → `isFreshGuide` false → regen path chạy.
3. Cập nhật prompt builder: neutral render values + legacy anchor export + anti-echo rules + repair instruction qua shared constant; cập nhật prompt-builder tests (asserts exact text sẽ vỡ — sửa đồng bộ).
4. Doc-comment cho `GUIDE_SCHEMA_VERSION` khớp thực tế mới (nếu chưa làm ở Phase 1).
5. Full suite `pnpm --filter @writebuddy/api test` + `pnpm run typecheck`.

## Success Criteria

- [x] Detector layering đúng: test chứng minh cached-echo (placeholder cũ) bị read-gate invalidate SAU khi prompt đã render neutral.
- [x] Verbatim echo không thể persist (test đỏ→xanh).
- [x] Single-coincidence match (1 chain hoặc 1 hint) không gây false reject (test có chủ đích).
- [x] Task 1 guide chứa anchor vẫn pass (task-gating test).
- [x] Detector không throw trên input dị hình (test).
- [x] Suite + typecheck green; admin GET/PATCH test fixtures không vỡ.

## Risk Assessment

- **Deploy lệch lớp / thiếu A**: nếu chỉ B, repair loop render lại prompt chứa ví dụ → echo tái diễn → throw → user gặp lỗi thay vì guide xấu. Giảm thiểu: một PR duy nhất gồm cả A+B; theo dõi tỷ lệ failed prewarm ngay sau deploy (Phase 3).
- **False positive trên guide hợp lệ**: ngưỡng mới (≥2/≥2/kết hợp) + task2-gating + chain-equality-per-element thiết kế chống FP; test single-match và test đề noise bắt buộc. FP còn lại tệ nhất chỉ tốn 1 repair attempt rồi pass — không rơi vào vòng regen vô hạn vì repair guide mới sẽ không match nữa.
- **Quên legacy anchors**: nếu detector soi nhầm neutral render values thay vì legacy anchors, cache echo cũ phục vụ vô hạn. Test "cached-echo invalidate sau neutral render" chặn đúng failure mode này.
- **Prompt churn lớn**: builders tests assert text chi tiết → chấp nhận sửa asserts đồng bộ trong cùng PR.
