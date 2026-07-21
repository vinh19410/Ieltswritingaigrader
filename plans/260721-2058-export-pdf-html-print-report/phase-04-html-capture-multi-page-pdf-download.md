---
phase: 4
title: "HTML capture multi-page PDF download"
status: pending
priority: P1
effort: "3h"
dependencies: [3]
---

# Phase 4: HTML capture multi-page PDF download

## Overview

Replace jspdf text line-writer in `renderAndDownloadGradingPdf` with off-screen React mount + html2canvas capture + jspdf multi-page compose + download.

## Requirements

- Functional: same public API `renderAndDownloadGradingPdf(documentModel, labels?)`.
- Functional: filename still `writebuddy-grading-{mode}-{stamp}.pdf`.
- Functional: multi-page when content taller than one A4 page.
- Functional: dynamic `import("html2canvas")` and `import("jspdf")` inside function.
- Functional: always unmount host even on error (`finally`).
- Non-functional: timeout guard; reject on failure so button shows error toast.
- Non-functional: no initial-bundle static import of html2canvas/jspdf.

## Architecture

```ts
export async function renderAndDownloadGradingPdf(model, labels) {
  const host = document.createElement("div");
  // style: fixed, off-screen, width 794, bg white, z-index -1
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    root.render(<GradingResultPrintReport ... />);
    await waitForLayout();
    const html2canvas = (await import("html2canvas")).default;
    const { jsPDF } = await import("jspdf");
    const canvas = await withTimeout(html2canvas(host, { scale: 2, backgroundColor: "#ffffff", useCORS: true }), 45000);
    // slice canvas into A4 pages on jsPDF
    doc.save(formatFilename(...));
  } finally {
    root.unmount();
    host.remove();
  }
}
```

A4 in mm: 210×297. Image width = page width; height per page = pageHeight * (canvas.width / pageWidth) in px.

Remove obsolete Unicode font VFS path from this module (print uses DOM fonts). Keep Noto in public if web uses it; optional print CSS `font-family: "Noto Sans", system-ui, sans-serif`.

## Related Code Files

- Modify: `apps/web/src/app/components/grading-result-pdf-export.ts` (primary)
- Create tests with mocked dynamic import / mocked createRoot if needed
- Touch: may need `react-dom/client` import (static OK — already in app)

## Implementation Steps

1. Implement off-screen host + React root mount of print report.
2. Dynamic import capture libs.
3. Multi-page canvas slice algorithm.
4. Preserve filename helper.
5. Delete dead jspdf text writer helpers once unused.
6. Unit test with mocks: assert `save` called with matching filename pattern; assert html2canvas invoked; assert host cleaned up after throw.

## Todo

- [x] Rewrite renderAndDownloadGradingPdf
- [x] Multi-page slice
- [x] Timeout + cleanup
- [x] Mocked unit tests green

## Success Criteria

- [x] One-click download works in browser (manual)
- [x] Full Test long content produces >1 page without crash
- [x] Dynamic import only
- [x] Errors surface to caller

## Risk Assessment

| Risk | Mitigation |
|------|------------|
| html2canvas + React 18 concurrent | wait double rAF + fonts.ready |
| Memory on long Full Test | scale 2 max; timeout |
| CORS fonts | local /fonts Noto or system fonts |

## TDD

Mock html2canvas return small canvas; mock jsPDF save; assert cleanup on success and failure.
