---
title: "Phase 1: Container-query wrap"
status: todo
priority: P1
effort: 1h
dependencies: []
---

# Phase 1: Container-query wrap

## Overview

Đặt named container trên pane hướng dẫn. `LabeledHint` + `IdeaChain` stack khi pane < 272px; hàng ngang khi ≥ 272px. Header title/badge `flex-wrap`. Desktop default 22% ≥1280 giữ row.

## Context Links

- [plan.md](./plan.md)
- [analysis](./reports/analysis-ipad-writing-guide-wrap.md)
- Primitives: `apps/web/src/app/components/essay-submission/writing-guide-section-primitives.tsx`
- Panel: `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx`
- Task 1 views (inherit, do not edit): `apps/web/src/app/components/essay-submission/writing-guide-task1-section-views.tsx`
- Pane: `apps/web/src/app/components/EssaySubmission.tsx` aside `#guide` + `overflow-hidden` group
- Existing `@container` pattern: `apps/web/src/app/components/ui/card.tsx`

## Requirements

- Functional: pane < 272px → label trên, hint dưới, full width, không clip
- Functional: pane ≥ 272px → hàng ngang như hiện tại (label gutter + hint wrap)
- Functional: header "Hướng dẫn viết bài" + badge wrap xuống dòng khi hẹp
- Non-functional: không JS / media-query viewport / đổi `getEssaySubmissionLayout`
- Non-functional: CQ đo width pane, không trừ `p-4`

## Architecture

```
aside#guide
  WritingGuidePanel
    wrapper @container/guide   ← measure full pane, not padded inner
      ScrollArea
        p-4 content
          LabeledHint / IdeaChain
            default: flex-col, label w-auto
            @min-[272px]/guide: flex-row + fixed label width
            text: always min-w-0 break-words
```

Threshold 272: Pro 11 22% ≈ 263 → stack; desktop 1280 22% ≈ 282 → row.

Nếu QA 1280 bị stack: container đang nằm trên `p-4` (inner ≈ 250). Đưa `@container/guide` ra wrapper ngoài, **giữ 272**. Không nhảy sang viewport `xl`.

## Related Code Files

- Modify: `apps/web/src/app/components/essay-submission/writing-guide-section-primitives.tsx`
- Modify: `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx`
- Create: không
- Delete: không

## Implementation Steps

1. Wrapper full-pane thêm `@container/guide`: **div bọc `@container/guide h-full` quanh `ScrollArea`** (red-team: an toàn hơn ScrollArea Root trên Safari CQ). Không gắn lên `div.space-y-5.p-4`. Không gắn lên Radix **Viewport** (Safari CQ có thể = 0). Nếu CQ=0 trên desktop: chuyển container lên `aside` trong `EssaySubmission` — `id="guide"` là ResizablePanel, không phải aside.
2. `LabeledHint`:
   - Row: `flex flex-col gap-1.5 @min-[272px]/guide:flex-row`
   - Label: `w-auto @min-[272px]/guide:w-32 @min-[272px]/guide:shrink-0` + existing type styles
   - Text: `min-w-0 break-words text-muted-foreground`
3. `IdeaChain` cùng rule; label rộng `w-16` khi row (giữ desktop).
4. Header `flex items-center gap-2` → thêm `flex-wrap`. Không CQ.
5. Không sửa Task 1 view files, layout helper, `minSize`, collocation, DeviceGuard.
6. Không thêm `labelWidth` / primitive mới. `IdeaChain` copy cùng class CQ.

## Todo

- [x] `@container/guide` trên wrapper full-pane
- [x] `LabeledHint` column → `@min-[272px]/guide:row`
- [x] `IdeaChain` cùng CQ
- [x] Text `min-w-0 break-words`
- [x] Header `flex-wrap`

## Success Criteria

- [x] Class list chứa `@container/guide` và `@min-[272px]/guide`
- [x] Không còn `flex` + `w-32 shrink-0` cứng trên mọi width
- [x] `essay-submission-layout.ts` không đổi
- [x] Task 1 views không edit

## Risk Assessment

- **Sai container root (high):** gắn CQ lên `p-4` → 1280 inner ≈ 250 → desktop stack. Signal: 1280 3-col stack. Response: move container ra ngoài, giữ 272. Không đổi sang `xl:`.
- **`@3xs` 256 (high):** Air/Pro 11 (~260–263) vẫn row + clip. Signal: screenshot vẫn cắt. Response: giữ 272, không `@3xs`.
- **ScrollArea đo 0 (low):** Safari CQ trên viewport ẩn. Signal: luôn stack kể cả desktop. Response: chuyển `@container/guide` lên `aside` trong `EssaySubmission`.
- **Assumption break:** user muốn Pro 13 3-col cũng stack. Signal: explicit ask. Response: vẫn B, nâng threshold ~304 — không chuyển A.

## Security Considerations

Không. Pure presentational CSS.

## Next Steps

Phase 2: source-read lock + iPad QA matrix.
