---
phase: 1
title: "Chọn cách viết bài"
status: completed
priority: P2
effort: "2h"
dependencies: []
---

# Phase 1: Chọn cách viết bài

## Goal

Phòng viết cho chọn bốn ô theo phần hoặc một ô tự do, không mất chữ khi đổi.

## Task 1.1 — Test đỏ trước

- Goal: test mô tả việc chuyển đổi, ghi nhớ và giao diện.
- Target files: tạo `apps/web/test/essay-view-mode.test.tsx`, dùng `test/client-dom.ts` cho phần bấm nút.
- Steps:
  1. Test `convertSections`: nối, tách theo dòng trống, tách theo xuống dòng, bài năm đoạn Task 2, bài nhiều đoạn Task 1, không mất từ.
  2. Test `readEssayViewMode` / `saveEssayViewMode`: mặc định, giá trị lạ, storage ném lỗi.
  3. Test component: mặc định bốn ô; bấm "Tự do" còn một ô có đủ chữ; bấm lại thì từng ô như cũ; mở lại vẫn "Tự do"; đang chấm thì nút bị khóa; `initialSections` bốn phần mở ở "Tự do" thành một ô.
- Verify: `cd apps/web && node --import tsx --test test/essay-view-mode.test.tsx` thoát khác 0 vì chưa có module. Qua hết ở bước này là sai.

## Task 1.2 — Chuyển đổi, ghi nhớ và nút chọn

- Goal: test của 1.1 xanh.
- Target files: tạo `apps/web/src/app/essay-view-mode.ts` (`EssayViewMode`, `readEssayViewMode`, `saveEssayViewMode`, `convertSections`, `createFreeSection`, `isFreeWriting`) và `apps/web/src/app/components/essay-submission/essay-view-mode-toggle.tsx`; sửa `structured-essay-form.tsx`, `EssaySubmission.tsx`, `routes/_fullscreen/submit.$questionId.tsx` (`getRevisionSections`), `i18n/locales/{vi,en}/submission.json`.
- Steps:
  1. `EssaySubmission` giữ `viewMode`; mọi chỗ khởi tạo hoặc đặt lại `sections` đi qua `convertSections`.
  2. Khi đổi chế độ, nhớ cặp trước/sau; nếu nội dung từng ô vẫn bằng bản sau thì trả lại bản trước. Xóa cặp này khi đổi đề hoặc đổi task.
  3. Form hiện nhãn và gợi ý riêng cho ô tự do, ô cao hơn, bỏ số từ theo phần vì trùng với tổng.
  4. `getRevisionSections` khi chỉ có chuỗi thì trả một phần tự do; editor tự tách theo chế độ.
- Success criteria: không đổi API, contracts hay Full Test.
- Verify: lệnh của 1.1 thoát 0; `pnpm --filter @writebuddy/web test` và `pnpm --filter @writebuddy/web typecheck` thoát 0.

## Task 1.3 — E2E và tài liệu

- Goal: hành vi chạy đúng trong trình duyệt thật và được ghi lại.
- Target files: tạo `tests/e2e/essay-view-mode.spec.ts`; sửa `docs/project-changelog.md`, `docs/codebase-summary.md`, `docs/design-guidelines.md`.
- Steps:
  1. E2E: viết từng phần, đổi sang tự do, sửa, tải lại vẫn tự do, bật rồi tắt bài mẫu, nộp và kiểm tra `content` gửi đi.
  2. Chụp ảnh sáng và tối ở 1180×820 và 1440×900 để xem bằng mắt.
  3. Ghi changelog và mô tả ngắn.
- Verify: `playwright test tests/e2e/essay-view-mode.spec.ts tests/e2e/tablet-rotation.spec.ts` thoát 0.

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
