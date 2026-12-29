---
title: "Viết lại bài không có ảnh gửi khóa AI đúng nhà cung cấp"
description: "Worker chỉ dùng LEARNING_CONTENT_API_KEY và LEARNING_CONTENT_BASE_URL theo cặp khi viết lại bài không có ảnh."
status: completed
priority: P1
effort: "1h"
tags: [api-worker, security, bugfix]
created: 2026-12-29
issue: 345
---

# Viết lại bài không có ảnh gửi khóa AI đúng nhà cung cấp

Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/345 · Mode: beta (`develop`) · Route: bugfix

## Nguyên nhân (đã chứng minh bằng test đỏ)

`resolveTextRewriteCredentials` (`apps/api-worker/src/workflows/grading-rewrite-openai.ts:57-64`) chọn khóa và địa chỉ riêng rẽ. Request ghi lại được khi chỉ đặt một nửa cặp:

| Cấu hình | Request gửi đi |
| --- | --- |
| Có khóa học liệu, thiếu địa chỉ | `learning-key` → `OPENAI_BASE_URL` |
| Có địa chỉ học liệu, thiếu khóa | `shared-key` → địa chỉ học liệu |
| Như trên, địa chỉ là DeepSeek | `shared-key` → `api.deepseek.com` |

## Quyết định

| Quyết định | Lý do |
| --- | --- |
| Đủ cặp thì dùng cặp đó. Thiếu cả hai thì dùng `OPENAI_API_KEY` và `OPENAI_BASE_URL`. Chỉ có một nửa thì báo lỗi, nêu tên biến thiếu, không gửi request | Không đoán được một nửa cặp thuộc nhà cung cấp nào. Viết lại bài không tốn lượt (`quotaCost: 0`, `grading-submit.ts:90`) và kết quả chấm không bị ảnh hưởng |
| Không dùng `resolveLearningContentRuntime` | Hàm này chỉ chặn DeepSeek, vẫn gửi khóa học liệu tới `OPENAI_BASE_URL`, và có model mặc định khác |
| Không sửa hàm đó trong issue này | API production trên VPS gọi nó lúc khởi động (`grading-rewrite.service.ts:43`). Thêm lỗi mới có thể làm API không khởi động được, mà chưa biết cấu hình VPS. Theo dõi ở #354 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Dùng khóa và địa chỉ theo cặp](./phase-01-pair-learning-key-and-url.md) | Completed |

## Success Criteria

- [x] Chỉ có một nửa cặp `LEARNING_CONTENT_*`: không có request nào được gửi, lỗi nêu tên biến thiếu.
- [x] Đủ cặp: gọi địa chỉ học liệu bằng khóa học liệu.
- [x] Không có biến nào trong cặp: gọi `OPENAI_BASE_URL`, hoặc OpenAI chính thức, bằng `OPENAI_API_KEY`.
- [x] Viết lại bài có ảnh không đổi.
- [x] Tài liệu nêu quy tắc và khác biệt với hướng dẫn viết, collocation, bài mẫu.
- [x] Có issue tiếp theo cho `resolveLearningContentRuntime` (#354).
- [x] Tài liệu yêu cầu đặt cả hai nửa dưới dạng Secret, vì `cf deploy` xóa biến thường chỉ đặt trên Dashboard.
- [ ] `Deploy staging` xanh sau khi merge. Bộ test này mở trang kết quả nên có thể kích hoạt viết lại bài, nhưng không kiểm tra kết quả; cần thử tay trên Staging (Task 1.5).

## Non-goals

- Đổi cách chọn model; đổi quy tắc khóa vision; đổi `apps/api` hay `packages/domain`; che khóa ở bước chấm bài (#344).

## Red Team Review

Hai người phản biện độc lập, 29/12/2026. 6 phát hiện, 4 khác nhau. Nhận cả 4. Cả hai kết luận cách sửa code là đúng.

| Mức | Phát hiện | Xử lý |
| --- | --- | --- |
| High | Địa chỉ được ghi là biến thường, mà `cf deploy` xóa biến thường chỉ đặt trên Dashboard (`scripts/deploy-api-worker.mjs:11-14`), nên cặp đủ thành một nửa. `docs/deployment-guide.md:92` nói ngược lại | Task 1.3, Risk |
| Medium | Viết lại bài không tốn lượt nên không có gì để hoàn (`grading-submit.ts:90`) | Sửa mục Quyết định |
| Medium | Đặt cặp mà không đặt `LEARNING_CONTENT_MODEL` thì Worker gọi model của `OPENAI_MODEL` ở nhà cung cấp học liệu (`grading-rewrite-openai.ts:84-87`) | Task 1.3 |
| Medium | Bộ test Staging có thể kích hoạt viết lại bài nhưng không kiểm tra; kiểm tra tay và issue tiếp theo chưa thành task | Task 1.5 |

## Validation Log

### Session 1 — 29/12/2026
- Kiểm chứng (Light, Fact Checker): 14 claim, 12 đúng, 2 sai (hoàn lượt, bộ test Staging), đã sửa. Failed: 0 sau khi sửa.
- Chưa kiểm được: biến đang đặt trên Staging (máy này chưa đăng nhập Cloudflare).
- Cố vấn `kongming`: CONDITIONAL, triển khai và merge vào `develop` được. Hai điều kiện còn lại nằm ở Task 1.5.
- Câu hỏi cho người dùng: không có. Cách xử lý một nửa cặp theo đúng hướng từ chối mà issue gợi ý.

### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-pair-learning-key-and-url.md`
- Decision deltas checked: 4 · Unresolved contradictions: 0

### Session 2 — 29/12/2026 (review diff)
- Review độc lập: 0 Critical, 1 Important (lệnh `cf workers secrets update` trong tài liệu thiếu tham số bắt buộc), 6 Minor. Đã sửa hết.
- Test của Worker: 263/263. Build và typecheck cả repo: 15/15. Tệp test sửa sau review chạy lại: 12/12.
