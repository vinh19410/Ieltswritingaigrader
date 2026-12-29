---
title: "Mọi tính năng AI dùng OpenAI, bỏ DeepSeek"
description: "Hướng dẫn viết, collocation, bài mẫu và viết lại bài không có ảnh dùng cùng khóa, địa chỉ và model với chấm bài; bỏ LEARNING_CONTENT_*."
status: in-progress
priority: P1
effort: "2h"
tags: [ai, api, api-worker, domain, refactor]
created: 2026-12-29
issue: 361
---

# Mọi tính năng AI dùng OpenAI, bỏ DeepSeek

Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/361 (gộp #354) · Mode: beta (`develop`) · Route: feature · Base: `62997ef`

## Hiện trạng (đọc code tại `62997ef`)

| Tính năng | Model hiện tại | Sau thay đổi |
| --- | --- | --- |
| Chấm bài, đọc ảnh/PDF, bài kiểm tra đầu vào, đọc hình Task 1, viết lại bài có ảnh, xóa watermark | OpenAI | Không đổi |
| Hướng dẫn viết, collocation, bài mẫu | `LEARNING_CONTENT_MODEL`, mặc định `deepseek-v4-flash` | `OPENAI_MODEL`, mặc định `gpt-6-luna` |
| Viết lại bài không có ảnh | VPS: như dòng trên. Worker: `LEARNING_CONTENT_MODEL`, rồi `OPENAI_MODEL` | `OPENAI_MODEL`, mặc định `gpt-6-luna` |

## Quyết định

| Quyết định | Ai, lý do |
| --- | --- |
| Bỏ hẳn DeepSeek và cả ba biến `LEARNING_CONTENT_API_KEY`, `LEARNING_CONTENT_BASE_URL`, `LEARNING_CONTENT_MODEL` | Người dùng chọn ngày 2026-12-29. Đảo quyết định của #222 và #240 |
| Gộp #354 vào đây; #356 chạy tiếp ở phiên khác | Người dùng chọn ngày 2026-12-29. Không còn cặp khóa/địa chỉ riêng thì không còn cách ghép sai |
| Biến cũ còn sót trên Staging hoặc VPS bị bỏ qua, không báo lỗi | Deploy không phụ thuộc việc dọn biến |
| Giữ giá `deepseek-v4-flash` trong `MODEL_PRICING` | Dòng cũ trong `ai_usage_logs` vẫn cần tính đúng chi phí |
| Không tăng version cache | Nội dung đã lưu vẫn hợp lệ; tạo lại hàng loạt tốn tiền và người dùng không yêu cầu |
| Giữ nguyên giới hạn token | Chưa có bằng chứng là thiếu. Kiểm tra bằng lần tạo thật trên Staging |
| Không sửa cách che khóa trong lỗi/log | Thuộc #356 |

## Rủi ro

- `gpt-6-luna` là model suy luận: token suy luận tính vào `max_completion_tokens` và phản hồi có thể chậm hơn. Kiểm tra bằng một lần tạo thật cho mỗi loại nội dung trên Staging.
- `OPENAI_BASE_URL` có thể đang trỏ tới gateway. Gateway đó đã phục vụ chấm bài bằng `OPENAI_MODEL`, nên cũng phục vụ được 4 tính năng này.
- **Quay lại:** revert PR, không có thay đổi dữ liệu. Code cũ mặc định `deepseek-v4-flash` khi thiếu `LEARNING_CONTENT_MODEL`, nên chỉ xóa ba biến cũ sau khi bản mới chạy ổn. Nếu đã xóa thì đặt lại `LEARNING_CONTENT_MODEL` bằng model mà `OPENAI_BASE_URL` phục vụ trước khi revert.
- Hướng dẫn viết của đề Task 2 có ảnh gửi `image_url` thật. Trước đây chỉ `api.deepseek.com` mới nhận ảnh dưới dạng chữ; mọi địa chỉ khác đã nhận như vậy.
- Client học liệu dùng timeout mặc định của SDK. Phiên #356 đang gom việc tạo client; ở đây chỉ đo thời gian tạo trên Staging.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Code và test](./phase-01-shared-openai-runtime.md) | Completed |
| 2 | [Phase 2: Tài liệu](./phase-02-docs.md) | Completed |

## Success Criteria

- [ ] Không còn code chạy thật nào đọc `LEARNING_CONTENT_*` hoặc rẽ nhánh theo `api.deepseek.com`.
- [ ] Đặt cả ba biến cũ trỏ sang DeepSeek: request vẫn đi tới `OPENAI_BASE_URL` (hoặc OpenAI chính thức) với `OPENAI_API_KEY` và `OPENAI_MODEL`, ở cả Worker và API VPS.
- [ ] Request chỉ dùng `max_completion_tokens`, không có `max_tokens` hay `thinking`.
- [ ] `pnpm test` và `pnpm run check` đạt.
- [ ] Sau khi lên Staging: tạo mới được học liệu cho ít nhất 5 đề mỗi loại (có cả Task 1 và Task 2) và viết lại được một bài Task 2 mới. Ghi lại thời gian; có 503 vì chạm trần thì tăng trần trước khi phát hành production. Worker không ghi số token của học liệu, nên đây chỉ là kiểm tra "tạo được".

## Red Team Review

Một reviewer, hai góc nhìn (bảo mật, phá giả định), ngày 2026-12-29. Không thấy đường code nào còn tới DeepSeek sau Phase 1.

| # | Mức | Phát hiện | Xử lý |
| --- | --- | --- | --- |
| 1 | High | Xóa biến cũ rồi revert thì học liệu lỗi | Accept: ghi thứ tự rollback ở mục Rủi ro và trong tài liệu |
| 2 | Medium | Hướng dẫn viết Task 2 có ảnh gửi `image_url` thật | Accept một phần: ghi rõ. Không thêm bộ lọc host, vì đây là hành vi sẵn có với mọi địa chỉ khác DeepSeek |
| 3 | Medium | Kiểm tra Staging thiếu viết lại bài, không thấy số token | Accept: thêm tiêu chí và nêu giới hạn |
| 4 | Medium | Client học liệu không có timeout riêng | Accept một phần: đo trên Staging; việc tạo client thuộc #356 |
| 5 | Medium | Test params không thể đỏ; thiếu bước build domain; thiếu 5 tệp test | Accept: sửa Phase 1 |
| 6 | Medium | Thiếu cảnh báo khóa có thể đã lộ; Verify của Phase 2 hẹp | Accept: sửa Phase 2 |
