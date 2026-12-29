---
title: "Viết lại bài Task 1 có ảnh gửi khóa AI đúng nhà cung cấp"
description: "Nhánh viết lại có ảnh của Worker dùng chung cách ghép khóa và địa chỉ với bước đọc ảnh đề."
status: completed
priority: P1
effort: "1h"
tags: [api-worker, security, bugfix]
created: 2026-12-29
issue: 339
---

# Viết lại bài Task 1 có ảnh gửi khóa AI đúng nhà cung cấp

Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/339 · Mode: beta (`develop`) · Route: bugfix

## Nguyên nhân (đã chứng minh bằng test)

- `runRewriteOpenAi` (`apps/api-worker/src/workflows/grading-rewrite-openai.ts:60-67`) chọn khóa và địa chỉ riêng rẽ. Khóa lùi về `OPENAI_API_KEY`, nhưng địa chỉ chỉ xét `OPENAI_VISION_BASE_URL` rồi tới `api.openai.com`, bỏ qua `OPENAI_BASE_URL`.
- Test mới `apps/api-worker/test/grading-rewrite-provider.test.ts` ghi lại request thật: đúng 2 trường hợp gửi sai địa chỉ (khóa chung + gateway, và như vậy với biến vision để trống), nhận `https://api.openai.com/v1/chat/completions`.
- `resolveVisionCredentials` trong `apps/api-worker/src/services/task1-visual-inventory-ai.ts:37-51` đã ghép đúng cho bước đọc ảnh đề.

## Quyết định

| Quyết định | Lý do |
| --- | --- |
| Hai nơi dùng chung `resolveVisionCredentials`, đặt trong `grading-rewrite-openai.ts` | Lỗi sinh ra vì có hai bản quy tắc. `task1-visual-inventory-ai.ts` đã import từ tệp này nên không tạo vòng import |
| `OPENAI_VISION_API_KEY` không bao giờ đi tới `OPENAI_BASE_URL` | Giữ quy tắc đang có |
| Che khóa trong lỗi của nhà cung cấp ở viết lại bài, như bước đọc ảnh đề | Có gateway nhắc lại khóa trong lỗi 401, và `grading-compensation.ts` lưu câu lỗi vào D1 |
| Không sửa `apps/api` (API cũ trên VPS) | `resolveVisionRuntime` ở đó cố ý không theo `OPENAI_BASE_URL`, có test và ghi trong `docs/deployment-guide.md`; issue chỉ nêu Worker |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Dùng chung cách ghép khóa và địa chỉ](./phase-01-shared-vision-credentials.md) | Completed |

## Success Criteria

- [x] Chỉ có `OPENAI_API_KEY` và `OPENAI_BASE_URL`: viết lại bài có ảnh gọi `OPENAI_BASE_URL`.
- [x] `OPENAI_VISION_BASE_URL` vẫn được ưu tiên; `OPENAI_VISION_API_KEY` không đi tới `OPENAI_BASE_URL`.
- [x] Không đặt địa chỉ nào: vẫn gọi `api.openai.com`.
- [x] Viết lại bài không có ảnh và bước đọc ảnh đề vẫn gọi đúng nơi như trước (có test).
- [x] Lỗi của nhà cung cấp khi viết lại bài không chứa khóa.
- [x] Tài liệu nói rõ Worker và API cũ khác nhau ở điểm này.
- [ ] `Deploy staging` xanh sau khi merge. Bộ test này chỉ chấm một bài Task 2, nên không chứng minh bản sửa trên Staging; cần viết lại tay một bài Task 1 mới có ảnh.

## Non-goals

- Đổi cách chọn model; đổi cặp `LEARNING_CONTENT_*` của bài không có ảnh; đổi `apps/api`; che khóa ở bước chấm bài (`grading-openai.ts`, issue riêng).

## Red Team Review

Hai người phản biện độc lập, 29/12/2026. 6 phát hiện, 4 khác nhau, đều Medium. Nhận cả 4.

| Mức | Phát hiện | Xử lý |
| --- | --- | --- |
| Medium | Viết lại bài không che khóa trong lỗi; lỗi được lưu vào D1 (`grading-compensation.ts:43`) | Thêm vào Task 1.1, 1.2 |
| Medium | "Vẫn lỗi như trước" không luôn đúng (`grading-rewrite-openai.ts:65`) | Viết lại mục Risk, nêu trong tài liệu |
| Medium | Không có test cho bài không có ảnh (`grading-rewrite.test.ts:87`) | Thêm hai trường hợp |
| Medium | Sót `docs/system-architecture.md:335` và bảng cấu hình Worker | Thêm vào Task 1.3 |

## Validation Log

### Session 1 — 29/12/2026
- Kiểm chứng (Light, Fact Checker): 7 claim, 6 đúng, 1 sai (mục Risk, đã sửa). Failed: 0 sau khi sửa.
- Cố vấn `kongming`: GO để triển khai; ba điều kiện trước khi merge (test bài không ảnh, tài liệu, ghi rõ cần kiểm tra tay trên Staging) đã đưa vào phase.
- Câu hỏi cho người dùng: không có. Issue đã nêu cách sửa.

### Whole-Plan Consistency Sweep
- Files reread: `plan.md`, `phase-01-shared-vision-credentials.md`
- Decision deltas checked: 4 · Unresolved contradictions: 0
