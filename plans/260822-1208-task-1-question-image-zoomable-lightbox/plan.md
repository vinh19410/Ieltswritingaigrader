---
title: "Task 1 question image zoomable lightbox"
description: "Nâng cấp dialog Phóng to ảnh đề Task 1 trong Writing Guide panel thành lightbox zoom/pan được (wheel, pinch, double-click, drag)."
status: completed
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
| [Phase 1](./phase-01-zoomable-image-lightbox.md) | Zoomable image lightbox | Completed (manual gesture check deferred to beta verification) |

## Success Criteria

- [ ] Mở dialog "Phóng to" từ Writing Guide panel (đề Task 1 có ảnh) → wheel/pinch/double-click zoom in-out được, zoom neo theo con trỏ/điểm chạm
- [ ] Dialog rộng ≥90vw trên desktop (không bị khóa ~512px bởi `sm:max-w-lg` của base DialogContent)
- [ ] Scale > 1 → kéo ảnh (mouse drag / 1 ngón) pan được, không kéo ảnh rời khỏi viewport (clamp); ctrl+wheel ở vùng letterbox zoom ảnh chứ không zoom trang
- [ ] Nút ZoomOut/ZoomIn/Reset + hiển thị % zoom hoạt động; ESC/đóng dialog → state zoom reset khi mở lại
- [ ] `pnpm --filter @writebuddy/web test` và `typecheck` pass, có unit test mới cho helpers + static markup test cho wiring panel↔dialog
- [ ] Không thay đổi hành vi nơi khác (panel Task 2, các view ảnh khác không đổi)

## Scope Notes

- **In scope**: duy nhất dialog phóng to hiện có trong `writing-guide-panel.tsx` (nơi duy nhất có hành vi "Phóng to" ảnh đề bài).
- **NOT in scope** (unrequested — chỉ làm nếu user yêu cầu thêm): thêm click-to-zoom cho ảnh Task 1 ở `full-test-session.tsx`, `grading-results-feedback-sections.tsx`, thumbnail `question-selection.tsx`, preview upload custom question; rotate; fullscreen API; zoom library.
- Docs impact: none (UI tweak, không đổi workflow/lệnh/kiến trúc).

## Cross-Plan Dependencies

Không có. Plan liên quan gần nhất `260818-1218-task-1-image-grounded-learning-content` đã `completed` và không đụng UI dialog này.

## Red Team Review

### Session — 2026-08-22
**Findings:** 16 raw → 13 sau dedup (12 accepted, 1 rejected)
**Severity breakdown:** 1 Critical, 5 High (raw), 10 Medium (raw)
**Reviewers:** Security Adversary (Fact Checker), Assumption Destroyer (Fact Checker) — Light tier

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | `sm:max-w-lg` của base DialogContent sống sót qua tailwind-merge → dialog khóa 32rem trên ≥640px, phá mục tiêu gần-fullscreen (evidence `ui/dialog.tsx:60`, `ui/utils.ts:5`) | Critical | Accept | Phase 1 Requirements/Architecture (`sm:max-w-none` bắt buộc + criterion ≥90vw) |
| 2 | Thiếu `draggable={false}`/`onDragStart` preventDefault → native HTML5 image drag chiếm mouse-drag pan | High | Accept | Phase 1 Requirements + Risk |
| 3 | Nút close X built-in (`ui/dialog.tsx:66-69`, absolute top-4 right-4) chồng canvas pan; toolbar không spec vị trí | High | Accept | Phase 1 Requirements/Architecture (toolbar bottom-center, pan guard `closest('button')`) |
| 4 | Size-capture lifecycle chỉ có `onLoad`: thiếu mount `complete` check, `onError`, re-capture khi resize/rotation (ResizeObserver) | High | Accept (gộp 2 reviewer) | Phase 1 Requirements NFR + Architecture |
| 5 | Wheel chỉ gắn image wrapper → letterbox chết, ctrl+wheel rơi vào browser page zoom | Medium | Accept | Phase 1 NFR + Architecture (gắn full-bleed surface) |
| 6 | `onPointerDownOutside` mặc định đóng dialog — pinch bắt đầu sát mép màn hình đóng dialog giữa gesture | Medium | Accept | Phase 1 Architecture (preventDefault khi gesture active) |
| 7 | Double-tap vs 1-ngón pan không phân biệt; đổi 1↔2 ngón không re-baseline → scale nhảy vọt | Medium | Accept | Phase 1 Requirements/Architecture (ngưỡng 8px/250ms + re-baseline) |
| 8 | Chrome Android gửi synthetic `wheel`+`ctrlKey` cho pinch → double-fire claim của plan sai | High | Accept | Phase 1 NFR/Architecture/Risk (touch-session flag, bỏ claim "không double-fire") |
| 9 | Invariant clamp phụ thuộc CSS img chưa pin — `w-full h-full object-contain` làm `getBoundingClientRect()` trả element box == viewport → ảnh kéo rời viewport | High | Accept | Phase 1 NFR + Architecture (pin `max-w-full max-h-full object-contain` flex-centered) |
| 10 | Không re-clamp khi container resize/rotation → viewportSize stale | Medium | Accept (gộp vào #4) | Phase 1 NFR/Architecture (ResizeObserver + re-clamp) |
| 11 | Pinch không đem delta midpoint → zoom+drag đồng thời bị clamp kéo ngược ("ảnh chống lại user") | Medium | Accept | Phase 1 Architecture (offset += midpoint delta, kèm unit test) |
| 12 | Claim test glob thiếu `test/*.test.tsx`; repo có sẵn pattern component test (renderToStaticMarkup) nhưng plan manual-only cho wiring | Medium | Accept | Phase 1 Related Code Files + Steps (thêm `writing-guide-panel-zoom-dialog.test.tsx`) |
| 13 | Validate scheme của `src` (chỉ https/data:image/relative) cho call site tương lai | Medium | **Reject** | — |

**Rejection rationale #13:** Threat model hiện tại: 1 call site duy nhất, `src` từ server writing-questions hoặc data-URL do chính user upload (`custom-question-setup.tsx:96`) — không có đường user nhập URL tự do, không có CSP hiện hữu. Boundary validation thêm vào bây giờ là speculative cho 4 call site NOT-in-scope. Thêm khi component thực sự được reuse (ghi nhớ cho call site thứ 2).

### Whole-Plan Consistency Sweep
- Đã re-read `plan.md` + `phase-01-zoomable-image-lightbox.md` sau khi áp findings.
- Xóa bỏ claim sai "wheel handler và touch handler là hai đường riêng nên không double-fire" (Risk Assessment) — thay bằng guard bắt buộc touch-session flag.
- Sửa claim test glob cho khớp script thật (`test/*.test.ts` + `test/*.test.tsx` + `src/app/components/*.test.ts`).
- Success Criteria cập nhật: thêm criterion dialog ≥90vw, letterbox ctrl+wheel, static markup test.
- Kiểm tra stale terms: không còn reference nào đến layout cũ (`max-w-none` đơn lẻ), wrapper-wheel, hay "không double-fire".
- Contradictions còn lại: **0**.
