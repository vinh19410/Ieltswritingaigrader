---
title: "Task 1 question image zoomable lightbox"
description: "Nâng cấp dialog Phóng to ảnh đề Task 1 trong Writing Guide panel thành lightbox zoom/pan được (wheel, pinch, double-click, drag)."
status: pending
priority: P2
effort: 3h
tags: [web, ui, task1, writing-guide, lightbox]
issue: 234
issueUrl: https://github.com/vinh19410/Ieltswritingaigrader/issues/234
branch: develop
blockedBy: []
blocks: []
created: 2026-08-22
---

# Task 1 question image zoomable lightbox

## Overview

Hiện tại ảnh đề bài Task 1 trong Writing Guide panel (`writing-guide-panel.tsx`) có nút "Phóng to" mở Dialog `max-w-4xl`, nhưng ảnh bên trong chỉ hiển thị fit-width — user **không thể phóng to/thu nhỏ tiếp** để đọc chi tiết biểu đồ. Plan này biến dialog đó thành lightbox zoom/pan được: wheel zoom (kể cả ctrl+wheel trackpad pinch), pinch 2 ngón (iPad/mobile — target chính của sản phẩm), double-click toggle zoom, kéo để pan khi đã zoom, kèm nút +/-/reset và % zoom.

Không thêm dependency mới — tự viết bằng Radix Dialog sẵn có + CSS transform + pointer/wheel/touch handlers, math tách thành pure helpers có unit test.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Dialog phóng to ảnh đề Task 1 cho phép zoom in/out tiếp (wheel, pinch, double-click, nút bấm) và pan bằng kéo | P1 |
| 2 | Zoom neo theo con trỏ/điểm chạm (zoom-around-point), pan bị clamp trong biên ảnh | P2 |
| 3 | Pure math helpers có unit test; typecheck + test pass | P2 |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| [Phase 1](./phase-01-zoomable-image-lightbox.md) | Zoomable image lightbox | Pending |

## Success Criteria

- [ ] Mở dialog "Phóng to" từ Writing Guide panel (đề Task 1 có ảnh) → wheel/pinch/double-click zoom in-out được, zoom neo theo con trỏ/điểm chạm
- [ ] Scale > 1 → kéo ảnh (mouse drag / 1 ngón) pan được, không kéo ảnh rời khỏi viewport (clamp)
- [ ] Nút ZoomOut/ZoomIn/Reset + hiển thị % zoom hoạt động; ESC/đóng dialog → state zoom reset khi mở lại
- [ ] `pnpm --filter @writebuddy/web test` và `typecheck` pass, có unit test mới cho helpers
- [ ] Không thay đổi hành vi nơi khác (panel Task 2, các view ảnh khác không đổi)

## Scope Notes

- **In scope**: duy nhất dialog phóng to hiện có trong `writing-guide-panel.tsx` (nơi duy nhất có hành vi "Phóng to" ảnh đề bài).
- **NOT in scope** (unrequested — chỉ làm nếu user yêu cầu thêm): thêm click-to-zoom cho ảnh Task 1 ở `full-test-session.tsx`, `grading-results-feedback-sections.tsx`, thumbnail `question-selection.tsx`, preview upload custom question; rotate; fullscreen API; zoom library.
- Docs impact: none (UI tweak, không đổi workflow/lệnh/kiến trúc).

## Cross-Plan Dependencies

Không có. Plan liên quan gần nhất `260818-1218-task-1-image-grounded-learning-content` đã `completed` và không đụng UI dialog này.
