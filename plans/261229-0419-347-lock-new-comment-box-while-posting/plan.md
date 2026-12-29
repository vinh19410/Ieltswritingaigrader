---
title: "Khóa ô viết bình luận mới trong lúc đang gửi"
description: "Ô viết bình luận mới ở trang bài chia sẻ không nhận chữ khi request gửi chưa xong, và mở lại ngay khi gửi xong."
status: completed
priority: P2
effort: "30m"
tags: [web, bugfix]
created: 2026-12-29
issue: 347
---

# Khóa ô viết bình luận mới trong lúc đang gửi

Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/347 · Mode: beta (`develop`) · Route: bugfix

## Nguyên nhân (đã chứng minh bằng test đỏ)

`createMutation.onSuccess` xóa trắng ô (`apps/web/src/app/components/shared-comments-section.tsx:42`), nhưng ô vẫn nhận chữ trong lúc chờ (`:77-84`). Chữ gõ sau khi bấm "Gửi bình luận" vì vậy bị xóa.

`onSuccess` còn chờ tải lại danh sách (`:43`), nên `isPending` vẫn đúng sau khi đã gửi xong. Hiện nút Gửi bị tắt thêm khoảng đó (`:104`); nếu chỉ thêm khóa thì ô cũng bị khóa thêm.

## Quyết định

| Quyết định | Lý do |
| --- | --- |
| Khóa bằng `disabled={createMutation.isPending}` | Issue yêu cầu làm giống ô sửa ở #335 |
| Không chờ tải lại danh sách trong `onSuccess` | Issue lưu ý việc này; #335 đã đổi `updateMutation` theo cùng cách |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Khóa ô viết bình luận mới](./phase-01-lock-new-comment-box.md) | Completed |

## Success Criteria

- [x] Sau khi bấm "Gửi bình luận", ô bị khóa cho tới khi request gửi kết thúc.
- [x] Gửi lỗi: ô mở khóa, giữ nguyên chữ đã gõ và hiện thông báo lỗi.
- [x] Gửi xong: ô trống, gõ và gửi được bình luận tiếp theo ngay khi danh sách còn đang tải; danh sách tải xong không xóa chữ mới.
- [ ] `Deploy staging` xanh sau khi merge.

## Non-goals

- Công tắc "Bình luận ẩn danh" vẫn gạt được khi đang gửi. Có mạng thì gạt không có tác dụng; nếu đã mất mạng từ trước khi bấm Gửi, request chờ có mạng rồi mới gửi, với giá trị mới nhất của công tắc. Không phải lỗi mất chữ, có từ trước: #351.
- Giới hạn thời gian cho request gửi, thêm chữ "Đang gửi…", tự lưu nháp.

## Red Team Review

Hai người phản biện độc lập, 29/12/2026. 2 phát hiện, 1 khác nhau (0 Critical, 0 High, 1 Medium). Đã nhận.

| Mức | Phát hiện | Xử lý |
| --- | --- | --- |
| Medium | Mô tả sai cơ chế của công tắc Ẩn danh: `mutations.retry` là `false` (`apps/web/src/app/query-client.ts:9-11`), request rớt giữa chừng thì báo lỗi chứ không gửi lại; và chưa có issue theo dõi | Viết lại mục Non-goals, mở #351 |

Một người đề nghị khóa luôn công tắc trong PR này. Không làm: issue #347 chỉ nói về ô nhập, và đây là lỗi khác, có từ trước.

## Validation Log

### Session 1 — 29/12/2026
- Kiểm chứng: các dòng dẫn trong plan khớp mã nguồn. Failed: 0 sau khi sửa.
- Cố vấn `kongming`: GO. Đã nhận hai góp ý: test phải gửi thật bình luận thứ hai; nói rõ rủi ro khi mất mạng.
- Câu hỏi cho người dùng: không có. Issue đã nêu cách sửa.
- Whole-plan sweep: không còn mâu thuẫn giữa `plan.md` và phase 1.

## Bằng chứng

- `shared-comment-create.test.tsx`: trước khi sửa 2 đạt, 2 đỏ; sau khi sửa 4/4. `shared-comment-edit.test.tsx` vẫn 11/11. Toàn bộ test web 842/842, typecheck sạch.
- Chromium thật, API giả lập, gõ bằng bàn phím: code cũ nhận thêm câu rồi mất khi gửi xong; code mới không nhận. Gửi lỗi thì gõ tiếp được. Gửi xong thì gõ và gửi tiếp được khi danh sách còn đang tải.
- Mất mạng rồi mới bấm Gửi: ô bị khóa, không có thông báo, chữ vẫn chọn được bằng chuột; có mạng lại thì tự gửi và mở khóa.
- Ảnh: `plans/evidence/347-*.png` (3 kích thước, sáng và tối).
