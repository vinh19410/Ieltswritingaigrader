---
title: "Phase 2: PDF renderer dynamic import"
status: todo
---

# Phase 2: PDF renderer dynamic import

## Overview

Turn pure `PdfExportDocument` into a downloadable PDF using dynamically imported `jspdf` and an embedded Unicode font for EN/VI text.

## Requirements

- [ ] Add `jspdf` to `@writebuddy/web` dependencies
- [ ] Ship `NotoSans-Regular.ttf` under `apps/web/public/fonts/` (OFL)
- [ ] `renderAndDownloadGradingPdf(document, labels)` dynamic-imports jspdf only when called
- [ ] Multi-page layout with simple margins, section headings, wrapped body text
- [ ] Filename pattern `writebuddy-grading-{mode}-{timestamp}.pdf`
- [ ] Footer AI disclaimer from labels

## Related Code Files

- Create: `apps/web/src/app/components/grading-result-pdf-export.ts`
- Create: `apps/web/public/fonts/NotoSans-Regular.ttf`
- Modify: `apps/web/package.json`

## Implementation Steps

1. `pnpm --filter @writebuddy/web add jspdf` (+ `@types` if needed).
2. Add Noto Sans Regular TTF to public fonts (download from Google Fonts OFL source).
3. Implement font loader: fetch `/fonts/NotoSans-Regular.ttf` → base64 VFS → `addFont` → `setFont`.
4. Implement section writer helpers (heading, kv lines, multi-line wrap, page-break check).
5. Map document fields to PDF order from issue outline.
6. Call `save(filename)`.

## Todo

- [ ] Install jspdf
- [ ] Add font asset
- [ ] Implement render + download helper
- [ ] Typecheck clean

## Success Criteria

- [ ] Dynamic import path exists (no static top-level jspdf import from UI entry components)
- [ ] Vietnamese sample strings render without throw
- [ ] Empty optional sections do not throw

## Risk Assessment

Font fetch failure → surface error to caller for toast. Keep renderer free of React.
