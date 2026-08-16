---
title: "Phase 1: Align layout helper + EssaySubmission"
status: todo
priority: P1
effort: 2h
dependencies: []
---

# Phase 1: Align layout helper + EssaySubmission

## Overview

Tách rule hiện panel thành helper thuần, rồi `EssaySubmission` dùng `lg` 1024 cho cả guide và collocation. Xóa `isXl`.

## Context Links

- Submit surface: `apps/web/src/routes/_fullscreen/submit.$questionId.tsx` — fullscreen, không sidebar
- Layout hiện tại: `apps/web/src/app/components/EssaySubmission.tsx` (`isLg` :100, `isXl` :101, `editorDefaultSize` :293, collocation gate :437)
- Pattern helper: `apps/web/src/app/components/product-device-guard.tsx` + `apps/web/test/product-device-guard.test.ts`
- Panel: `apps/web/src/app/components/essay-submission/collocation-suggestions-panel.tsx`
- Query: `collocationSuggestionsQueryOptions` — `enabled=false` cho `custom` / `fallback-*`

## Requirements

- Functional: official question, viewport ≥1024 → mount `ResizablePanel id="collocations"` bên phải
- Functional: custom question → không mount panel collocation (mọi width)
- Functional: viewport <1024 → không guide, không collocation
- Non-functional: `guideDefaultSize + editorDefaultSize + collocationDefaultSize` = 100 khi cả 2 side panel; 22+78 khi chỉ guide; 100 khi không side panel
- Non-functional: không thêm media query 1280; không UA iPad

## Architecture

```
width + isCustomQuestion
  → getEssaySubmissionLayout()
  → { showGuide, showCollocations, guideDefaultSize, editorDefaultSize, collocationDefaultSize }
  → EssaySubmission renders ResizablePanel(s)
```

`EssaySubmission` chỉ giữ `const isLg = useMediaQuery("(min-width: 1024px)")`.
Truyền `width` vào helper bằng `isLg ? 1024 : 1023` **hoặc** gọi helper với flag boolean tương đương — miễn output giống bảng test. Ưu tiên API `{ width, isCustomQuestion }` để test width thật (1024/1133/1180/1194/1366) không cần mock matchMedia.

SSR/`useMediaQuery` init: giữ hành vi hiện tại (đọc `window.matchMedia` khi có window).

Không prefetch collocation ngoài lúc panel mount + sample-mode highlight query đã có.

## Related Code Files

- Create: `apps/web/src/app/components/essay-submission/essay-submission-layout.ts`
- Modify: `apps/web/src/app/components/EssaySubmission.tsx`
- Delete: không

## Implementation Steps

1. Tạo `getEssaySubmissionLayout({ width, isCustomQuestion })`:
   - `showGuide = width >= 1024`
   - `showCollocations = width >= 1024 && !isCustomQuestion`
   - sizes: cả 2 → guide 22 / editor 56 / collo 22; chỉ guide → 22 / 78 / 0; không side → 0 / 100 / 0
2. `EssaySubmission`:
   - Xóa `isXl` và query `min-width: 1280px`
   - `layout = getEssaySubmissionLayout({ width: isLg ? 1024 : 1023, isCustomQuestion })` — đủ vì helper chỉ có 1 ngưỡng 1024. Comment: viewport ≥1024 đều cùng layout; width cụ thể chỉ cần ở unit test
   - `ResizablePanel` guide khi `layout.showGuide`, defaultSize từ helper
   - Editor `defaultSize={layout.editorDefaultSize}`
   - Collocation khi `layout.showCollocations`
3. Không đổi `minSize` (15 / 40 / 15), copy handler, sample-mode highlight.
4. Không sửa Full Test, DeviceGuard, custom query enable.

## Success Criteria

- [x] `isXl` không còn trong `EssaySubmission.tsx`
- [x] Official + `isLg` true → 3 panel ids: `guide`, `editor`, `collocations`
- [x] Custom + `isLg` true → `guide` + `editor` only
- [x] `defaultSize` 3 cột = 22+56+22

## Risk Assessment

- **Editor hẹp trên Mini 1024 (medium):** editor ~573px. Signal: QA không gõ nổi / header wrap xấu. Response: hạ default 18/64/18 — **không** ẩn guide. Không đổi ratio trong phase này.
- **Lazy-gen cost (medium):** mount panel = GET collocations, gen-on-miss (public GET sẵn có ở `xl`). Signal: iPad cohort spike AI. Response: không prefetch sớm hơn mount; cold-cache = skeleton/generic như desktop. Prewarm CLI là local-only — không lấy làm mitigation production.
- **Desktop 1024–1279 cũng 3 cột (accepted):** hệ quả viewport, đúng design-guidelines. Không phải bug.

## Security Considerations

Không đổi auth/API (ngoài scope). Mount panel vẫn gọi GET collocations hiện có — cùng path desktop `xl`, thêm viewport `lg`. Query `enabled` chỉ là client gate, không phải authz.
