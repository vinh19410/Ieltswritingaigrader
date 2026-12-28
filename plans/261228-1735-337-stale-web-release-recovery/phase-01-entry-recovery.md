---
phase: 1
title: "Trang tự hồi phục"
status: completed
priority: P1
effort: "2h"
dependencies: []
---

# Phase 1: Trang tự hồi phục

## Goal
Khi trình duyệt không tải được tệp chính của app, trang tự tải lại có giới hạn, rồi mới hiện nút "Tải lại".

## Files to Create / Modify
- Create: `apps/web/test/entry-load-recovery.test.ts`
- Modify: `apps/web/index.html`, `tests/staging/learner-journey.spec.ts`

## Tasks & Steps

### Task 1.1 — Test đỏ
- Goal: các test chạy script inline thật của `index.html` trong `vm`, như `analytics-page-address.test.ts`.
- Target files: `apps/web/test/entry-load-recovery.test.ts`.
- Ca kiểm: thiếu script chính thì tải lại; 3 lần rồi hiện nút; nút đặt lại bộ đếm; `load` không lỗi thì xoá bộ đếm; bộ đếm không phải số coi như hết lượt; cả `sessionStorage` lẫn `localStorage` ném lỗi thì vẫn hiện nút; bỏ qua `modulepreload`, script của host khác và lỗi sau `load`; hai lỗi trong một lần tải chỉ tải lại một lần; trên `/reset-password` và `/sso-callback` địa chỉ có mã được khôi phục ngay, không qua `history.replaceState` đã bị móc, và GA vẫn tắt sau khi chạy hết `dataLayer`; CSS lỗi thì tải lại ngay một lần, riêng trang callback thì không.
- Success criteria: test mô tả hành vi, chưa có mã.
- Verify: `cd apps/web && node --import tsx --test test/entry-load-recovery.test.ts` exits non-zero với assertion failure (đỏ là đúng).

### Task 1.2 — Script hồi phục
- Goal: script inline đầu tiên trong `<head>`.
- Target files: `apps/web/index.html`.
- Steps:
  1. Nghe `error` ở pha capture; chỉ nhận `script[type=module]` và `link[rel=stylesheet]` cùng origin, đường dẫn `/assets/`.
  2. Script chính lỗi trên trang callback: khoá cờ `ga-disable-…` bằng `Object.defineProperty(writable: false)`, rồi khôi phục địa chỉ bằng `History.prototype.replaceState` **ngay lập tức**, để tự tải lại, nút và F5 đều giữ được mã.
  3. Đếm số lần trong `sessionStorage`; chờ 0,5 giây, 2 giây, 4 giây rồi `reload()`; mỗi lần tải trang chỉ hẹn một lần.
  4. CSS lỗi: app vẫn chạy được, nên chỉ tải lại ngay một lần và không bao giờ trên trang callback (app có thể đang dùng mã).
  5. Hết lượt hoặc storage bị chặn: hiện thông báo và nút, chữ cố định đặt bằng `textContent`, ngôn ngữ đọc trong `try` riêng, mặc định tiếng Việt.
  6. Sự kiện `load`: gỡ listener; không có lỗi thì xoá bộ đếm.
- Success criteria: test ở 1.1 xanh, test analytics không đổi.
- Verify: `cd apps/web && node --import tsx --test test/entry-load-recovery.test.ts test/analytics-page-address.test.ts` exits 0.

### Task 1.3 — Test trên bản Staging thật
- Goal: chặn tệp chính một lần thì form đăng nhập vẫn hiện; chặn mãi thì hiện nút; `/reset-password?token=` vẫn nhận token và địa chỉ sạch.
- Target files: `tests/staging/learner-journey.spec.ts` (không dùng tài khoản, không gọi AI).
- Verify: chạy cùng kịch bản với bản build ở máy trong Chromium thật; mọi kịch bản đạt.

## Failure Protocol
If any Verify step does not meet its stated pass condition, STOP this phase.
Do not improvise a fix, retry blindly, or reason around the failure.
Spawn the `kongming` subagent for next-step counsel and pass:
- the phase and task id,
- what you attempted (the steps you ran),
- the exact command and its full output, with secrets, tokens and personal
  data redacted and each redaction named,
- the pass condition it failed to meet.
Apply kongming's guidance, then re-run the Verify step.
If `kongming` cannot be spawned in this environment, STOP and report the same
failure evidence to the user. Never continue by self-reasoning.
