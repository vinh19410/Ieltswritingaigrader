---
title: "Khóa ô sửa bình luận trong lúc đang lưu"
description: "Ô sửa bình luận ở trang bài chia sẻ không nhận chữ khi request lưu của chính bình luận đó chưa xong, kể cả sau khi Hủy rồi mở lại."
status: completed
priority: P2
effort: "1h"
tags: [web, bugfix]
created: 2026-12-29
issue: 335
---

# Khóa ô sửa bình luận trong lúc đang lưu

Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/335 · Mode: beta (`develop`) · Route: bugfix

## Nguyên nhân (đã chứng minh bằng test đỏ)

`updateMutation.onSuccess` luôn đóng ô sửa của bình luận vừa lưu (`shared-comments-section.tsx:56`), nhưng ô vẫn nhận chữ trong lúc chờ (`:156-162`). Có hai đường mất chữ:

1. Bấm Lưu rồi gõ tiếp vào ô.
2. Bấm Lưu, bấm Hủy, mở lại rồi gõ. Nút Hủy gọi `updateMutation.reset()` (`:178`): request vẫn chạy nhưng component quên là đang lưu. Hủy ô sửa của bình luận khác cũng gây ra việc này.

## Quyết định

| Quyết định | Lý do |
| --- | --- |
| Khóa bằng `disabled` | Issue gợi ý khóa; `global-feedback-button.tsx:183` đã làm vậy và kiểu mờ có sẵn trong `ui/textarea.tsx` |
| Chỉ khóa bình luận đang lưu | Trong lúc lưu A vẫn sửa được B, hành vi này đã có test |
| Hủy vẫn đóng được ô khi đang lưu, chỉ không `reset()` | `reset()` là nguyên nhân của đường mất chữ thứ hai |
| Nút Lưu vẫn bị tắt cho mọi bình luận khi có một request lưu đang chạy | `useMutation` chỉ nhớ lần gọi cuối; lưu B khi A chưa xong sẽ làm A mở khóa |
| Lưu lỗi sau khi Hủy thì nay hiện thông báo lỗi | Người dùng đã bấm Lưu và việc đó thất bại; trước đây lỗi bị giấu |
| Không chờ tải lại danh sách trong `onSuccess` | Nếu chờ, `isPending` còn đúng sau khi đã lưu, và ô mở lại sẽ bị khóa oan cho tới khi danh sách tải xong |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Khóa ô sửa](./phase-01-lock-editor.md) | Completed |

## Success Criteria

- [x] Sau khi bấm Lưu, ô sửa bị khóa cho tới khi lưu xong; không gõ thêm được nên không mất chữ.
- [x] Lưu lỗi khi ô vẫn đang mở: ô mở khóa và giữ nguyên chữ đã gõ.
- [x] Hủy rồi mở lại trong lúc đang lưu: ô vẫn khóa.
- [x] Ô sửa của bình luận khác không bị khóa; lưu xong thì sửa tiếp được ngay, không phải chờ danh sách.
- [ ] `Deploy staging` xanh sau khi merge.

## Non-goals

- Ô viết bình luận mới (`createMutation`) có lỗi tương tự nhưng issue chỉ nói về ô sửa: ghi issue riêng.
- Giữ chữ đã gõ khi người dùng tự rời ô (Hủy, hoặc mở ô khác) rồi request lưu lỗi: có từ trước.
- Giới hạn thời gian cho request lưu. Khi request treo, chưa lưu được bình luận nào cho tới khi nó kết thúc hoặc tải lại trang.
- Hủy request đang bay, thêm chữ "Đang lưu…", tự lưu nháp.

## Red Team Review

Hai người phản biện độc lập, 29/12/2026. 7 phát hiện, 4 khác nhau (0 Critical, 0 High, 4 Medium). Nhận cả 4.

| Mức | Phát hiện | Xử lý |
| --- | --- | --- |
| Medium | Lý do "không bị kẹt khi mạng chậm" sai một nửa: Hủy không mở lại nút Lưu (`shared-comments-section.tsx:167`) | Sửa lý do, ghi giới hạn vào Non-goals |
| Medium | Lưu lỗi sau khi Hủy nay hiện thông báo (`:218`) mà plan không nói | Ghi thành quyết định, thêm test |
| Medium | Tiêu chí "lưu lỗi thì giữ chữ" sai khi người dùng đã rời ô (`:197`) | Thu hẹp tiêu chí |
| Medium | Dẫn sai dòng `global-feedback-button.tsx` | Sửa thành `:183` |

## Validation Log

### Session 1 — 29/12/2026
- Kiểm chứng: các dòng dẫn trong plan khớp mã nguồn. Failed: 0 sau khi sửa.
- Cố vấn `kongming`: GO cho chẩn đoán và cả ba chỗ sửa; đồng ý để ô viết bình luận mới ra issue riêng.
- Câu hỏi cho người dùng: không có. Issue đã nêu cách sửa.
- Whole-plan sweep: không còn mâu thuẫn giữa `plan.md` và phase 1.

## Bằng chứng

- `shared-comment-edit.test.tsx`: trước khi sửa 7 đạt, 4 đỏ; sau khi sửa 11/11. Toàn bộ test web 838/838, typecheck sạch.
- Chromium thật, API giả lập, gõ bằng bàn phím: code cũ nhận thêm câu rồi mất khi lưu xong; code mới không nhận. Lưu lỗi thì gõ tiếp được. Hủy rồi mở lại vẫn khóa.
- Ảnh: `plans/evidence/335-*.png` (3 kích thước, sáng và tối).
