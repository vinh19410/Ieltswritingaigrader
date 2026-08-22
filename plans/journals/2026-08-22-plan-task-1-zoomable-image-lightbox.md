---
title: Plan Task 1 zoomable image lightbox
date: 2026-08-22
summary: "Lập kế hoạch lightbox zoom/pan cho dialog Phóng to ảnh đề Task 1 (issue #234)"
---

# Plan Task 1 zoomable image lightbox

## What happened
- User yêu cầu: dialog "Phóng to" ảnh đề Task 1 (Writing Guide panel) phải zoom in/out tiếp được — hiện chỉ hiển thị fit-width trong Dialog max-w-4xl.
- ak:plan --github --advice, mode fast (auto-detect: scope hẹp, 1 chỗ duy nhất có hành vi phóng to — writing-guide-panel.tsx:71).
- Không có zoom lib trong deps → thiết kế tự viết: Radix Dialog + CSS transform + pure helpers, không dependency mới.
- Test glob của web chỉ chạy flat (`test/*.test.ts`, `src/app/components/*.test.ts`) → test helpers phải đặt ở `apps/web/test/`, không đặt trong subdir `essay-submission/`.

## Decision
- HOLD SCOPE: chỉ nâng cấp dialog hiện có; KHÔNG thêm click-to-zoom cho full-test/grading-results/question-card (unrequested).
- Zoom-around-point bằng math thuần (computeZoomOffset), clamp offset đối xứng [-max,+max] mỗi trục, scale clamp [1,5].
- Hai đường gesture tách bạch: wheel handler (chuột + ctrl+wheel trackpad) và touch handler (pinch 2 ngón riêng, không qua wheel).
- Kongming (--advice) GO với điều kiện — đã áp 3 fix vào plan: clamp offset range đối xứng tường minh, công thức pinch + tách handler, gate zoom/pan tới khi img onLoad capture rendered size (chống race).

## Next steps
- Issue #234 (label ready to review) chờ human review; plan tại plans/260822-1208-task-1-question-image-zoomable-lightbox/.
- Implement qua /ak:cook; verify test + typecheck + manual wheel/pinch/drag trên dev server.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
