---
phase: 1
title: "Thumbnail component + table column"
status: completed
priority: P2
effort: "1.5h"
dependencies: []
---

# Phase 1: Thumbnail component + table column

## Goal
`/admin/questions` shows a lazy-loaded, click-to-zoom thumbnail for each question that has an `imageUrl`.

## Files to Create / Modify
- Create: `apps/web/src/app/components/admin-question-image-thumbnail.tsx`
- Create: `apps/web/src/app/components/admin-question-image-thumbnail.test.ts`
- Modify: `apps/web/src/app/components/admin-questions-table.tsx`

## Tasks & Steps
1. Create `AdminQuestionImageThumbnail({ url, alt })`:
   - No `url` or non-`http(s)` URL (`!/^https?:\/\/.+/i.test(url.trim())`) → render `<span className="text-xs text-muted-foreground">—</span>`.
   - Otherwise a `<button type="button">` (fixed `h-12 w-16`, rounded border, `bg-muted`, `cursor-zoom-in`, `aria-label="Phóng to ảnh câu hỏi"`) wrapping `<img src={url} alt={alt} loading="lazy" decoding="async" className="h-full w-full object-contain" />`.
   - Local `failed` state via `onError`, reset via `useEffect` whenever `url` changes; when failed render an `ImageOff` lucide icon in the same box instead of the `<img>` (button stays clickable so the dialog can still try the full image).
   - Click sets `open` state and renders `ZoomableImageDialog` (`./essay-submission/zoomable-image-dialog`) with `src={url}` and `alt`.
   - Call `event.stopPropagation()` in the click handler so future row-level click handlers are not triggered.
   <!-- Updated: Red Team Session 1 - reset failed state on url change and guard http(s) URL -->
2. In `admin-questions-table.tsx` add a `<TableHead className="w-20">Ảnh</TableHead>` right after the checkbox column and a matching `<TableCell>` rendering `<AdminQuestionImageThumbnail url={question.imageUrl} alt={question.title} />`.
3. Add a render test (same `react-dom/server` + `node:test` style as `admin-question-image-upload.test.ts`):
   - with url → markup contains `loading="lazy"` and the url;
   - without url → markup contains `—` and no `<img`.

## Verification
- `pnpm --filter @writebuddy/web test`
- `pnpm --filter @writebuddy/web typecheck` (or root `pnpm run typecheck`)
