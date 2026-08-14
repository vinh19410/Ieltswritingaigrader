---
title: "Ship 191 beta: writing guide collocations, bold ideas, academic tone PR to develop"
date: 2026-08-14
summary: "Issue #191 panel Huong dan viet bai Task 2: bo collocation chips nhung trong body (CollocationSuggestionsPanel/fetchCollocations la surface duy nhat), bold hierarchy, academic register; stripBodyCollocations() la choke point duy nhat sau zod parse; GUIDE_SCHEMA_VERSION bump v1->v2 regen cache lazy; plan goc sai 3 tien de (dist committed, Task 1 byte-identical, vi du contractions) deu bi red-team bat bang file:line truoc khi code; +5 tests, contracts 105/105 api 759/759 web 144/144, review 9/10 zero critical, kongming GO x3."
---

# Ship #191 — Writing guide: bỏ collocation nhúng, bold ideas, academic tone → beta (develop)

**Date**: 2026-08-14
**Severity**: Medium (plan gốc chứa 3 tiền đề sai, tất cả bị red-team bắt trước khi code)
**Component**: Task 2 "Hướng dẫn viết bài" panel — system prompt, `parseGeneratedWritingGuide`, `packages/contracts` zod schema, web UI
**Status**: Resolved — PR `feat/191-writing-guide-bold-ideas-academic-tone` → `develop` (beta mode)

## What Happened

Issue #191 (WriteBuddy IELTS grader, panel "Hướng dẫn viết bài" Task 2): (1) bỏ collocation chips nhúng trong body sections — `CollocationSuggestionsPanel` bên phải (endpoint `fetchCollocations` riêng) trở thành bề mặt collocation duy nhất; (2) bold visual hierarchy — `topicSentence` font-semibold, dòng Idea `font-medium text-foreground`; (3) academic register cho hint do AI sinh.

## The Brutal Truth

Plan gốc sai thực tế ở 3 chỗ: claimed contracts dist "đã được commit" (dist đang gitignored), claimed Task 1 `buildTask1System` "byte-identical" (bất khả thi khi đổi text shared `guideRepairFor`), và mô tả "casual example with contractions" không tồn tại. Cả 3 đều bị red-team host bắt bằng evidence file:line trước khi viết dòng code đầu tiên. Vừa nhẹ nhõm vừa ngại: gate hoạt động đúng nghĩa, nhưng mình đã viết plan với 3 "sự thật" về repo mà không verify lấy một lần.

## Technical Details (6 quyết định chính)

1. Dọn prompt ở MỌI path: JSON shape, hard limits, VÀ cả 2 repair path `'truncated'` + `'structure'` — red-team bắt repair path `'truncated'` vẫn chỉ thị "2-3 collocations per body"; plan gốc bỏ sót đúng chỗ này.
2. Strip tất định: `stripBodyCollocations()` trong `parseGeneratedWritingGuide` zero hóa collocation của body section sau zod parse — một choke point duy nhất phủ initial generation, repair attempt, lẫn prewarm. Bất biến: mọi doc đóng dấu `GUIDE_SCHEMA_VERSION` v2 luôn đã strip, bất kể thói quen model.
3. Bump `GUIDE_SCHEMA_VERSION` `2026-08-14-v1` → `v2` regenerate cache lazy. Trade-off đã biết: doc Task 1 cũng regenerate (hằng số dùng chung task) — chấp nhận, mitigate post-deploy bằng lệnh prewarm có sẵn.
4. Zod schema contracts KHÔNG đổi shape (`collocations` giữ `.max(6).default([])` để tương thích doc cache cũ); chỉ cập nhật comment đánh dấu field là legacy. Không commit dist.
5. `buildTask1System` source không đụng; chấp nhận text change của shared `guideRepairFor` áp cho cả 2 task (red-team sửa lại claim "byte-identical" vô lý của plan).
6. Rule academic register hòa giải với ràng buộc OUTPUT LANGUAGE tiếng Việt (hint vẫn tiếng Việt; academic opener tiếng Anh chỉ xuất hiện làm ví dụ trong ngoặc kép) — red-team bắt xung đột với limit "<=25 từ tiếng Việt".

## Tests & Review

- TDD red→green; +5 test mới, gồm regex `/collocation/i` quét toàn bộ system message cho CẢ no-repair lẫn repair system, và unit test cho strip.
- Đếm cuối sau merge với develop: contracts 105/105, api 759/759, web 144/144, root typecheck 5/5, web build OK.
- Chuỗi review: red-team plan (6 findings chấp nhận + apply), tester agent 8/8 acceptance criteria, code-reviewer 9/10 zero critical, kongming advisory GO ở 3 checkpoint.

## Root Cause & Lessons

- Cả 3 tiền đề sai đều cùng một loại: claim về trạng thái repo không verify. Quy tắc rút ra: mọi câu "file X đang Y" trong plan phải đi kèm file:line đã đọc, không ngoại lệ.
- Repair path là path thật, không phải footnote. Sửa prompt sinh mà quên prompt repair = sửa một nửa hệ thống; regex `/collocation/i` quét toàn bộ system message là cách rẻ nhất để chắn trọn cả hai.

## Next Steps

- Merge PR → develop; chạy prewarm sau deploy để đỡ regenerate Task 1 ở request đầu tiên.

Status: DONE
Summary: Journal ship #191 đã lưu tại plans/journals/2026-08-14-ship-191-beta-writing-guide-collocations-bold-academic.md (tiếng Việt, ~60 dòng, mirror cấu trúc journal ship #81).

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
