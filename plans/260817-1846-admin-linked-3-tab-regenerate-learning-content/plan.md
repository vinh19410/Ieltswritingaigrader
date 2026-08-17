---
title: "Admin: tạo lại theo framework hiện tại = regenerate cả 3 tab"
description: "Một nút trên phần Nội dung học (cache) chạy G→C→E với force để guide, collocations, bài mẫu liên kết và đồng bộ."
status: pending
priority: P1
effort: "1d"
issue: 220
branch: develop
tags: [feature, admin, frontend, writing-questions, ai-framework]
blockedBy: []
blocks: []
created: 2026-08-17
---

# Admin: tạo lại theo framework hiện tại = regenerate cả 3 tab

## Overview

Owner (VI): phần **"Nội dung học (cache)"** khi chọn tạo lại theo framework hiện tại thì **re-generate toàn bộ cả 3 tab** để data liên kết/đồng bộ — như yêu cầu trước (invariant #200: guide ↔ collocations ↔ essay).

Hiện trạng (ship #196/#218): 3 nút in-tab, mỗi nút 1 POST, **không** `force`. Regen 1 tab để sibling lệch — essay `sourceHash` neo digest(guide)+digest(collocations); Task 1 collocations đọc `visualType` từ guide.

Giải pháp (kongming GO 2026-08-17): **1 nút section**, confirm 3 AI, client tuần tự `POST generate-writing-guide|collocations|sample-essay?force=true` theo **G → C → E**. Không endpoint mới. Không mega-request. GET/PATCH vẫn 0 AI.

## Scope Challenge

HOLD SCOPE. Không `--yagni`.

- Existing: 3 POST + 3 mutation + `invalidateAllSurfaces` + `generateBusy`.
- Requested: 1 action = cả 3 tab linked. Deliver đủ.
- Complexity: ~10 file web + tests. 0 service mới. 3 phase.

## Cross-Plan Dependencies

| Rel | Plan | Note |
|-----|------|------|
| Follow-up | [`260815-0911`](../260815-0911-admin-generate-review-ai-surfaces-before-publish/plan.md) (issue #196, shipped) | Override **chỉ** "Tạo tất cả out-of-scope" + "UI never force" cho **1** action linked. Giữ 1 surface/HTTP, 3 POST, 409 essay lẻ, archived 409. |
| Context | issue #200 (closed) | Invariant đồng bộ 3 surface — không cook lại scaffold. |
| Nền | `260817-1012` (completed, #216) | Edit page + 3 tab + GET `validity`. |

`blockedBy`/`blocks`: rỗng — endpoint đã merge `develop`.

## Locked decisions (kongming GO — cấm đảo)

| # | Decision | Do not |
|---|---------|--------|
| 1 | Client sequential 3 POST sẵn có + `?force=true` | Mega POST; chỉ gọi essay + auto-deps |
| 2 | Thứ tự **G → C → E**. Stop khi fail. Resume từ bước fail (đừng force lại bước 200) | Parallel G∥C; retry cả 3 sau G 200 |
| 3 | 1 nút cạnh heading "Nội dung học (cache)". **Bỏ** 3 nút in-tab | Hybrid; 3 clone cùng pipeline; giữ in-tab no-force |
| 4 | Nút **hiện** kể cả khi 3×`current` (trừ archived disabled) | Ẩn khi current; reuse `shouldShowRegenerateButton` hide-on-current |
| 5 | Confirm: 3 AI, ~45–180s, wipe draft 3 tab, published → public có thể lazy essay nếu pipeline đứt | Copy cascade "essay sẽ stale" |
| 6 | `generateBusy` ôm **cả chuỗi**. 1 mutation | 3 pending rời; đóng dialog = hết pending |
| 7 | Essay POST lẻ giữ `assertEssayDependenciesCurrent`. Deps trong `generateOnDemand` **không** force | Nới 409; forward force vào deps E |
| 8 | GET/PATCH 0 AI | Nhét generate vào GET/PATCH |

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Client force + mutation G→C→E](./phase-01-start.md) | Pending |
| 2 | [UI nút section + copy](./phase-02-ui-section-button-and-copy.md) | Pending |
| 3 | [Tests + amend 260815 + docs](./phase-03-tests-and-260815-amend.md) | Pending |

1 → 2 → 3 sequential. Phase 3 tests có thể bắt đầu song song sau phase 1 hook test.

## Success Criteria

- [ ] 1 confirm → 3 POST `?force=true` đúng thứ tự; 3×200 → cả 3 `validity: current` và essay `sourceHash` = digest(G mới)+digest(C mới)
- [ ] G hoặc C fail → E không gọi; retry không POST lại bước đã 200
- [ ] 3×`current` vẫn thấy nút; archived disabled; 1 chain không 429
- [ ] GET/PATCH vẫn 0 AI; không endpoint mới
- [ ] `pnpm --filter @writebuddy/web typecheck` + web tests liên quan xanh

## Non-goals

Job/SSE, `POST generate-learning-content`, bulk, đảo public lazy-gen, force trên caller khác, giữ nút per-tab.

## Docs impact

**Minor.** `docs/system-architecture.md` admin edit page còn ghi "zero generate affordances" (stale sau #196). Phase 3 sửa 1 câu: 1 nút linked G→C→E. Không changelog nội bộ.

## Reports

- [Scout](../reports/scout-linked-3tab-regenerate.md)
- [Researcher 01 orchestration](../reports/researcher-01-linked-regenerate-orchestration.md)
- [Researcher 02 UI/tests](../reports/researcher-02-current-regenerate-ui-tests.md)
- [Kongming](../reports/kongming-260817-linked-3tab-regenerate.md)

## Open questions

None blocking. Live Caddy/CF timeout chưa inspect — A không phụ thuộc giả định 100s.

<!-- slug: admin-linked-3-tab-regenerate-learning-content -->
