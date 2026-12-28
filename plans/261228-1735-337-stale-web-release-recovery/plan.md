---
title: "Trang mở từ bản web cũ không còn trắng sau khi deploy"
description: "Tự hồi phục khi tệp chính của bản web bị thiếu, trả 404 cho tệp thiếu trong /assets, chỉ chạy test Staging khi bản mới đã ổn định."
status: completed
priority: P1
effort: "4h"
tags: [web, deploy, bugfix]
created: 2026-12-28
issue: 337
---

# Trang mở từ bản web cũ không còn trắng sau khi deploy

Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/337 · Mode: beta (`develop`) · Route: bugfix

## Nguyên nhân (đã chứng minh bằng Chromium thật)

- **Tệp của trang con bị thiếu:** TanStack Router tự tải lại một lần rồi chạy tiếp. Nếu vẫn thiếu, hiện "Đã xảy ra lỗi" với nút "Tải lại". Không trắng (đã thử cả trên bundle Staging đang chạy, API giả lập).
- **Tệp chính `/assets/index-*.js` bị thiếu, dù chỉ một lần:** trắng vĩnh viễn, vì chưa có mã nào chạy để hồi phục. Xảy ra khi HTML bản mới đến từ máy chủ Cloudflare đã có bản mới còn tệp JS lại hỏi máy chủ chưa có (Cloudflare gọi là deployment propagation, kéo dài vài giây).
- Bước "Check the web app" dừng ở lần đúng đầu tiên, nên test có thể chạy giữa lúc bản mới đang lan.

## Quyết định

| Quyết định | Lý do |
| --- | --- |
| 404 bằng `404-page` + `_redirects`, không thêm Worker script | `cf deploy ./dist` từ chối dự án có entrypoint; Worker script buộc đổi bố cục `dist` và hai script deploy |
| Route không có trong `_redirects` vẫn mở được app, chỉ khác mã 404 | `404.html` là bản sao của `index.html` |
| Không đổi cách router tự tải lại | Đã hoạt động đúng, đã có nút |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Trang tự hồi phục](./phase-01-entry-recovery.md) | Completed |
| 2 | [Phase 2: 404 cho tệp thiếu và chờ bản mới ổn định](./phase-02-missing-assets-and-release-check.md) | Completed |

## Success Criteria

- [x] Tệp chính thiếu một lần: trang tự tải lại và dùng được.
- [x] Tệp chính thiếu mãi: sau tối đa 3 lần tự tải lại, hiện thông báo có nút "Tải lại"; không lặp vô hạn.
- [x] Mã một lần của `/reset-password` và `/sso-callback` không mất khi tự tải lại, bấm nút hay F5, và không lọt vào analytics.
- [x] `/assets/<không tồn tại>` trả 404; mọi route của app trả 200.
- [x] Test Staging chỉ chạy sau 5 lần kiểm tra đúng liên tiếp.
- [ ] `Deploy staging` xanh sau khi merge.

## Non-goals

- Giữ tệp của bản cũ trong bản mới; Worker script cho web; đổi cơ chế tải lại của router.

## Red Team Review

Hai người phản biện độc lập, 28/12/2026. 8 phát hiện, 7 khác nhau (1 Critical, 3 High, 3 Medium). Nhận cả 7.

| Mức | Phát hiện | Xử lý |
| --- | --- | --- |
| Critical | `.gitignore:101` bỏ qua `assets/`, nên `public/assets/404.html` không lên CI và chặn mọi lần deploy | Bỏ tệp này; `404.html` ở gốc đã trả 404 |
| High | Nút "Tải lại" và F5 làm mất mã một lần (`index.html:22`) | Khôi phục địa chỉ ngay khi script chính lỗi |
| High | `gtag()` bật lại cờ `ga-disable` (`index.html:53-55`) | Khoá cờ bằng `defineProperty` |
| High | CSS lỗi có thể khiến mã Google đã dùng bị gửi lại (`google-sign-in.ts:41`) | CSS không bao giờ gây tải lại trên trang callback |
| Medium | Đọc `localStorage` ném lỗi khi storage bị chặn | Đọc trong `try` riêng |
| Medium | Bộ đếm không phải số gây lặp vô hạn | Coi như hết lượt |
| Medium | Bước kiểm tra vẫn đạt khi máy chủ còn trả HTML cũ | So tệp chính với `dist/index.html` vừa build |

## Validation Log

### Session 1 — 28/12/2026
- Kiểm chứng: `_redirects` với `404-page` đúng trên `wrangler dev` (route 200, `/assets/nope.js` 404); `cf deploy --dry-run` nhận `_redirects`; bản build chỉ có một tệp CSS; link trong email và OAuth đều nằm trong `fullPaths`. Failed: 0.
- Cố vấn `kongming`: CONDITIONAL, bốn điều kiện đã đưa vào hai phase. Phần chỉ chứng minh được trên Cloudflare thật là Task 2.2 sau khi merge.
- Câu hỏi cho người dùng: không có. Issue đã nêu cả ba hướng sửa.
- Whole-plan sweep: không còn mâu thuẫn giữa `plan.md` và hai phase.
