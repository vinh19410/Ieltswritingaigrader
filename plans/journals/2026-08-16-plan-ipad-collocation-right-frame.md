---
title: Plan iPad collocation right frame
date: 2026-08-16
summary: "Hạ collocation panel từ xl 1280 xuống lg 1024 cho iPad Mini/Air/Pro landscape; issue #204 ready to review."
---

# Plan iPad collocation right frame

## What happened

User: mọi iPad (mini/air/pro) phải hiện collocation ở frame phải. `/ak:plan --github --advice`.

Root cause: `EssaySubmission.tsx` hiện guide ở `lg` 1024 nhưng collocation ở `xl` 1280. DeviceGuard bắt iPad landscape. Mini/Air/Pro 11" (1024–1194) mất frame phải. Submit là `/_fullscreen` (không sidebar).

## Decision

HOLD SCOPE. Mode FAST. Kongming GO A: cùng `lg` với guide, extract `getEssaySubmissionLayout`, custom vẫn ẩn, không đụng Full Test/DeviceGuard, ratio 22/56/22 đến khi Mini QA fail.

Plan: `plans/260816-1558-show-ipad-collocation-right-frame/`
Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/204 (`ready to review`)

## Next steps

`/ak:cook` cả 2 phase một PR. Pass `--advice` xuống cook.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
