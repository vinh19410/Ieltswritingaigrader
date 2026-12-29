---
title: "Ảnh đề thay mới luôn có địa chỉ mới"
description: "Mỗi lần tải ảnh đề lên dùng một tên tệp mới trên R2, và nút tạo lại 3 nội dung chạy từ đầu sau khi đề hoặc ảnh thay đổi."
status: completed
priority: P2
effort: "2h"
tags: [api-worker, web, admin, bugfix]
created: 2026-12-29
issue: 336
---

# Ảnh đề thay mới luôn có địa chỉ mới

Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/336 · Mode: beta (`develop`) · Route: bugfix

## Nguyên nhân

- `resolveUploadKey` (`apps/api-worker/src/services/admin-r2-upload.ts:19`) trả lại đúng khoá R2 cũ khi ảnh đang dùng nằm trên R2, và `manual/<questionId>.<ext>` khi không. Ảnh mới ghi đè ảnh cũ, địa chỉ không đổi.
- `cms.writebuddy.io.vn` trả `cache-control: max-age=14400` và `cf-cache-status: HIT` (đo ngày 29/12/2026). Code không xoá cache. Trình duyệt, Worker và nhà cung cấp AI đều đọc qua địa chỉ này.
- Nội dung Task 1 được coi là còn đúng khi địa chỉ ảnh khớp (`packages/domain/src/writing-questions/task1-visual-inventory.ts:111`), nên ghi đè tại chỗ cũng không làm nội dung cũ hết hạn.
- Nút "tạo lại 3 nội dung" nhớ bước lỗi theo mã câu hỏi cho đến khi tải lại trang. Ảnh đổi thì hướng dẫn và collocations hết hạn, nên bước bài mẫu trả 409 mãi (`apps/api-worker/src/routes/admin/admin-learning-content.ts:43`).

Chưa tái hiện bằng cách ghi đè ảnh thật trên Staging. Việc dùng lại khoá được chứng minh bằng test của Worker.

## Quyết định

| Quyết định | Lý do |
| --- | --- |
| Khoá mới: `writing-questions/manual/<questionId>-<uuid>.<ext>`; chưa có câu hỏi thì `tmp-<uuid>` như cũ | Đúng gợi ý của issue; vẫn tìm được ảnh theo câu hỏi |
| Bỏ `existingImageUrl` ở web và API | Chỉ dùng để tìm khoá cũ. Tab cũ còn gửi thì API bỏ qua |
| Giữ tệp cũ trên R2 | Form chưa lưu và cache còn trỏ tới nó |
| Giữ nguyên quy tắc `contentHash` | Nếu giữ hash cũ khi ảnh đổi, lần crawl sau sẽ đặt lại ảnh cũ (`apps/api-worker/src/routes/internal/writing-questions-batch.ts:19`) |
| Quên bước lỗi sau khi Save có đổi task, type, prompt hoặc ảnh, và sau khi xoá watermark | Chạy tiếp từ giữa sẽ dùng hướng dẫn của đề cũ |
| Quên cả khi Save hoặc xoá watermark báo lỗi | Máy chủ có thể đã lưu xong |
| Quên khi bước bài mẫu trả 409 | Thoát được vòng lặp cả khi người khác hoặc tab khác thay ảnh |
| Đề đổi giữa lượt tạo lại: dừng trước bước kế tiếp và báo cho admin | Task 2 không trả 409, nên lượt đó sẽ báo thành công với hướng dẫn của đề cũ |
| Save chỉ gửi địa chỉ ảnh khi vừa tải ảnh lên | Form mở từ trước còn giữ địa chỉ cũ, gửi lại sẽ đưa ảnh cũ trở về |

## Hệ quả đã chấp nhận

- Ảnh công khai chỉ đổi khi bấm Save. Trước đây nó đổi ngay lúc tải lên.
- Đề crawl từ YouPass được thay ảnh có `contentHash` mới, nên lần crawl sau thêm một bản nháp trùng để admin duyệt. Sửa tiêu đề hoặc prompt hiện đã như vậy.

- Save ảnh mới cho đề Task 1 đang published làm nội dung AI hết hạn; lượt xem công khai kế tiếp tạo lại. Cảnh báo sẵn có lúc Save chỉ hiện khi đề đã có bài mẫu.
- Ảnh cũ vẫn mở được bằng địa chỉ cũ.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Khoá mới và quên bước lỗi](./phase-01-new-image-key-and-step-reset.md) | Completed |

## Success Criteria

- [x] Tải ảnh hai lần cho cùng câu hỏi cho hai địa chỉ khác nhau; tệp đầu còn nguyên.
- [x] Sau khi thay ảnh và Save, nút "tạo lại 3 nội dung" chạy từ hướng dẫn viết, không cần tải lại trang.
- [x] Save trong lúc đang tạo lại: không chạy hai lượt song song, và lượt bị lỗi không để lại bước lỗi cũ.
- [x] Form mở trước khi thay ảnh, sửa tiêu đề rồi Save: ảnh mới được giữ.
- [x] Lỗi mà không đổi đề thì lần sau vẫn chạy tiếp từ bước lỗi như trước.
- [ ] CI và `Deploy staging` xanh sau khi merge.

## Non-goals

- Đổi khoá khi xoá watermark: `remove-watermark` vẫn ghi đè tại chỗ. Đổi khoá sẽ khiến đề đang published tự tạo lại nội dung bằng AI mà không cảnh báo, nên cần quyết định riêng (#349).
- API cũ `apps/api`; dọn tệp cũ trên R2; đổi hợp đồng crawler.

## Red Team Review

Hai người phản biện độc lập, 29/12/2026: 11 phát hiện, 8 khác nhau (2 High, 6 Medium). Nhận 6, ghi nhận 2.

| Mức | Phát hiện | Xử lý |
| --- | --- | --- |
| High | Form cũ Save sẽ đưa ảnh cũ trở lại (`apps/web/src/app/components/admin-question-form.tsx:86`) | Chỉ gửi `imageUrl` sau khi tải ảnh lên |
| High | Lượt đang chạy vẫn báo thành công với hướng dẫn của đề cũ (`run-admin-question-regenerate-all-learning-content.ts:67`) | Dừng trước bước kế tiếp |
| Medium | 409 lặp mãi khi ảnh đổi từ nơi khác | Quên bước lỗi khi bài mẫu trả 409 |
| Medium | Mất tên bước và cảnh báo đề published khi không ghi nhớ bước lỗi (`use-admin-question-regenerate-all-learning-content.ts:57`) | Lỗi tự mang tên bước |
| Medium | Không test nào kiểm tra `questionId` xấu (`admin-r2-upload.ts:33`) | Thêm ca 400 |
| Medium | Lệnh e2e thiếu bước chạy web, và CI không chạy e2e này | Ghi rõ trong Task 1.4; logic runner và payload có unit test trong CI |
| Medium | Cảnh báo chi phí AI không phủ đề chưa có bài mẫu | Ghi nhận: có từ trước, không đổi |
| Medium | Quên bước lỗi cả khi đổi task, type, prompt là rộng hơn issue | Giữ: chạy tiếp từ giữa sẽ dùng hướng dẫn của đề cũ. Ghi rõ trong PR |

## Validation Log

### Session 1 — 29/12/2026
- Kiểm chứng: header cache đo trên ba ảnh thật; các dẫn chứng `file:line` được hai người phản biện đối chiếu, một dòng lệch đã sửa. Failed: 0.
- Cố vấn `kongming`: CONDITIONAL, bốn điều kiện đã đưa vào plan, gồm bỏ đề xuất giữ nguyên `contentHash`.
- Câu hỏi cho người dùng: không có câu nào chặn việc sửa. Khoá của `remove-watermark` tách thành issue riêng.
- Whole-plan sweep: không còn mâu thuẫn giữa `plan.md` và phase.

### Trước khi ship — 29/12/2026
- Review độc lập: 0 Critical, 0 Important, 4 Minor, đã sửa hết. Form mở từ trước giờ hiện ảnh đang lưu.
- Cố vấn `kongming`: CONDITIONAL. Test đã chạy lại xanh trên đúng bản vá; thử tay trên Staging là việc phải làm trước khi đưa lên production.
