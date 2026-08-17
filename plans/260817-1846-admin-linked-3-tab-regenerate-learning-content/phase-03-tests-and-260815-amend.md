---
phase: 3
title: "Tests + amend 260815 + docs"
status: pending
priority: P2
effort: "3h"
dependencies: [1, 2]
---

# Phase 3: Tests + amend 260815 + docs

## Overview

Bổ sung test pipeline/UI (suite hiện gần như không cover regenerate). Ghi đè có chủ đích lên plan 260815. Sửa 1 câu architecture.

## Requirements

- Functional tests:
  - Hook (nếu chưa đủ ở phase 1): mid-chain, force query, resume, invalidate.
  - Button: confirm trước mutate; pending chặn double-click; copy 3 surface.
  - Surfaces: 1 nút gần heading; 0 nút in-tab; archived disabled.
  - Flags: current → **show** linked button (đảo matrix cũ).
  - API: **giữ** `generate.test.ts` 409 essay-without-deps (POST E lẻ). Không thêm handler → không đụng `HANDLER_NAMES`.
- Docs:
  - `docs/system-architecture.md` admin web: thay "zero generate affordances" bằng 1 nút linked G→C→E (`?force=true`), GET/PATCH 0 AI.
  - `plans/260815-0911-.../plan.md`: ghi follow-up — "Tạo tất cả" + UI-force **override chỉ action linked** này. Phase 4–5 per-surface button **superseded**.
- Non-functional: không weakening test GET/PATCH 0 AI.

## Architecture

Không đổi runtime. Test dùng pattern `admin-question-learning-surfaces-tabs.test.tsx` (RTL) + hook test mock `fetch`/`authFetch`.

## Related Code Files

- Create: `apps/web/src/app/components/admin-question-regenerate-linked-learning-content-button.test.tsx` (tên khớp file phase 2)
- Modify: `apps/web/test/admin-question-learning-surfaces-tabs.test.tsx` (assert 1 nút section, 0 per-tab generate)
- Modify: `apps/web/src/app/components/admin-question-surface-flags.test.ts`
- Modify: `docs/system-architecture.md` (~dòng 216)
- Modify: `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/plan.md` (follow-up note)

## Implementation Steps

1. Viết/hoàn thiện test button + surfaces integration.
2. Chạy `pnpm --filter @writebuddy/web test` (affected) + `pnpm --filter @writebuddy/api test -- admin-writing-questions.generate` (409 vẫn đúng).
3. Amend 260815: 5–10 dòng ở đầu Overview — không rewrite phases đã ship.
4. Sửa `system-architecture.md` 1 câu.
5. Smoke tay trên dev: draft empty (3× force), published 3×current (reroll), abort giả (stop C) → E không đổi.

## Success Criteria

- [ ] Test mới cover: order G→C→E, `force=true`, mid-chain không gọi E, 1 nút section, current vẫn hiện nút
- [ ] Essay POST lẻ vẫn 409 khi deps chưa current
- [ ] 260815 ghi rõ superseded per-tab generate UI
- [ ] Architecture docs khớp hành vi
- [ ] Typecheck + affected tests xanh

## Risk Assessment

- Phase-05 cũ tick success "regen G → essay stale → nút E" — document chết, đừng viết test giữ hành vi đó.
- Amend 260815 quá tay làm plan completed trông như chưa ship. Response: chỉ thêm "Follow-up" + link plan này.
