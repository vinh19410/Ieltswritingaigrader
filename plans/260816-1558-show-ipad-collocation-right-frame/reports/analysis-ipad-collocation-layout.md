---
title: "Analysis: iPad collocation right frame"
created: 2026-08-16
---

# Analysis: iPad collocation right frame

## Summary

Collocation phải khóa `xl` 1280. iPad landscape Mini/Air/Pro 11" (1024–1194) lọt DeviceGuard nhưng mất frame phải. Fix: cùng `lg` 1024 với guide.

## Findings

| Surface | Evidence | Effect |
|---------|----------|--------|
| Guide trái | `EssaySubmission.tsx` `isLg` min-width 1024 | Hiện trên mọi iPad landscape |
| Collocation phải | `isXl && !isCustomQuestion` min-width 1280 | Chỉ Pro 13" 1366 |
| Default sizes | 22 / 56 / 22 khi xl; 22 / 78 khi lg | Quên đổi size khi hạ breakpoint → 22+78+22=122 |
| DeviceGuard | portrait 768–1279 rotate; landscape supported | iPad chỉ dùng landscape |
| Submit shell | `/_fullscreen/submit/$questionId` no sidebar | 1024 ≈ full CSS width |
| Full Test | `full-test-session.tsx` 2-pane exam | Không in-scope |
| Custom | `!isCustomQuestion` + query disabled | Giữ ẩn |

## Viewport matrix (landscape CSS px)

| Device | Width | Guard | Guide now | Collo now | After |
|--------|------:|-------|:---------:|:---------:|:-----:|
| Mini 5 | 1024 | ok | yes | no | yes |
| Mini 6 | 1133 | ok | yes | no | yes |
| Air 11" | 1180 | ok | yes | no | yes |
| Pro 11" | 1194 | ok | yes | no | yes |
| Pro 13" | 1366 | ok | yes | yes | yes |

## Kongming

GO A. Giữ custom ẩn. Xóa `isXl`. Không ẩn guide. Risk chính: editor Mini ~573px. Fallback sau QA: 18/64/18.

## Unresolved questions

None — custom im lặng = giữ ẩn. Full Test không xin.

## Scope Challenge

- Existing: 3-pane + DeviceGuard + design-guidelines `lg` cho iPad Air
- Requested: mọi iPad hiện collocation frame phải
- Complexity: ~4 files, 1 helper, 0 service mới, 2 phase
- Selected mode: HOLD SCOPE
