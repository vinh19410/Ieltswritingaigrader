---
title: "Không lưu khóa AI vào D1 khi chấm bài lỗi"
description: "Che khóa AI trong lỗi của nhà cung cấp ở mọi bước chấm bài của Worker trước khi lỗi được lưu."
status: completed
priority: P1
effort: "1h"
tags: [api-worker, security, bugfix]
created: 2026-12-29
issue: 344
---

# Không lưu khóa AI vào D1 khi chấm bài lỗi

Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/344 · Mode: beta (`develop`) · Route: bugfix

## Nguyên nhân (đã chứng minh bằng test)

Có nhà cung cấp nhắc lại khóa trong câu lỗi 401. SDK `openai` đưa nguyên câu đó vào `error.message`, và Worker lưu nó vào `ai_usage_logs.error`:

| Bước gọi AI | Nơi lưu |
| --- | --- |
| Chấm một bài (`runSingleGradingOpenAi` trong `apps/api-worker/src/workflows/grading-openai.ts`) | `grading-compensation.ts:55` |
| Task 2 của Full Test khi Task 1 đã chấm xong (`task2FailureMessage` của `runCallOpenAiStep`) | `grading-persist-builders.ts:175` |
| Đọc ảnh, tải PDF, đọc PDF (`apps/api-worker/src/extraction/openai-file-bridge.ts`) | `grading-compensation.ts:55` |
| Bài kiểm tra đầu vào (`runEntryTestCompletion` trong `apps/api-worker/src/services/onboarding-service.ts`) | `gradeEntryTest` |

`apps/api-worker/test/grading-provider-key-redaction.test.ts` chạy các đường này với nhà cung cấp giả trả 401 có khóa, rồi đọc lại dòng trong D1: trước khi sửa, cả sáu đều chứa khóa. Viết lại bài và bước đọc ảnh đề đã che khóa (#339).

## Quyết định

| Quyết định | Lý do |
| --- | --- |
| Dùng lại `redactApiKey`, che ngay tại lệnh gọi AI | Issue gợi ý như vậy; nơi gọi biết đúng khóa đã gửi, và lỗi sạch trước khi rời bước `call-openai` |
| `extractBinaryViaOpenAi` che một lần cho cả ba lệnh gọi | Lệnh gọi thêm sau này trong tệp cũng được che |
| `redactApiKey` bỏ qua khóa rỗng và chỉ sửa câu lỗi có chứa khóa | `replaceAll('', …)` chèn `[redacted]` vào giữa mọi ký tự, làm hỏng câu "not configured"; lỗi không liên quan giữ nguyên |
| Sửa cả bài kiểm tra đầu vào, dù issue không nêu | Cùng khóa, cùng cột D1, cũng là chấm bài |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Che khóa ở mọi bước chấm bài](./phase-01-redact-grading-key.md) | Completed |

## Success Criteria

- [x] Lỗi 401 có nhắc lại khóa: `ai_usage_logs.error` chứa `[redacted]`, không chứa khóa, ở cả sáu đường trên.
- [x] Phần còn lại của câu lỗi giữ nguyên, để vẫn biết vì sao lỗi.
- [x] Thiếu khóa: vẫn báo "AI extraction service is not configured", mã `HTTP_503`.
- [x] Mã lỗi, hoàn lượt và số lần gọi AI không đổi.
- [ ] `Deploy staging` xanh sau khi merge. Bộ test này chỉ chứng minh đường chấm bình thường không hỏng, không chứng minh việc che khóa.

## Non-goals

- Xóa khóa có thể đã nằm trong D1 từ trước: cần quyền đọc dữ liệu thật và do người vận hành quyết định.
- Log console khi tạo nội dung học (`learning-content-ai.ts`): không vào D1, tách thành #356.
- Gom các client AI về một factory lọc khóa ngay trong `fetch`: bền hơn, nhưng đụng tới năm nơi có timeout và số lần thử lại khác nhau.
- `apps/api` (API cũ trên VPS); `remove-watermark-core.ts` (đã không đưa câu lỗi gốc ra ngoài).

## Red Team Review

Một người phản biện độc lập với hai góc nhìn (bảo mật, giả định), 29/12/2026. 0 Critical, 0 High, 1 Medium. Không tìm thấy đường nào khác đưa khóa vào D1.

| Mức | Phát hiện | Xử lý |
| --- | --- | --- |
| Medium | Plan không nói `extractBinaryViaOpenAi` phải che bằng khóa đã `trim`; khóa lưu kèm ký tự xuống dòng sẽ lọt và test không bắt được (`openai-file-bridge.ts:48`) | Nhận. Ghi rõ ở Task 1.2; khóa trong test có `\n` ở cuối |

## Validation Log

### Session 1 — 29/12/2026
- Kiểm chứng (Light, Fact Checker): các claim về tệp, nơi lưu, import vòng và mã lỗi đều đúng. Failed: 0.
- Cố vấn `kongming`: GO để triển khai. Nhận hai chỉnh nhỏ cho `redactApiKey` (bỏ qua khóa rỗng, chỉ sửa câu lỗi có chứa khóa).
- Câu hỏi cho người dùng: không có. Issue đã nêu cách sửa.

### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-redact-grading-key.md`
- Decision deltas checked: 3 · Unresolved contradictions: 0
