---
phase: 3
title: "Print report React layout"
status: pending
priority: P1
effort: "3h"
dependencies: [2]
---

# Phase 3: Print report React layout

## Overview

Build off-screen React print layout that maps pure `PdfExportDocument` + UI labels into a linearized visual report (header, overall, criteria cards, feedback, essay, errors, rewrite).

## Requirements

- Functional: render all document sections without Tabs/interactive annotation.
- Functional: criteria always full stack with band badge + color bar.
- Functional: skip empty optional fields (strengthsSummary, improvedEssay, prompt, etc.).
- Functional: Full Test shows overall block + task sections; unavailable sections show reason.
- Non-functional: fixed content width suitable for A4 capture (~794px); white background; solid Tailwind colors (no fragile filters).
- Non-functional: `break-inside: avoid` on card-like blocks where CSS allows.

## Architecture

```tsx
export type GradingResultPrintReportProps = {
  document: PdfExportDocument;
  labels: PdfExportUiLabels; // reuse type from export module or shared labels type
};

export function GradingResultPrintReport({ document, labels }: GradingResultPrintReportProps) {
  // header brand + title + date + mode
  // overall score emphasis
  // for each section: task label, scores, criteria cards, essay, errors, rewrite
  // footer disclaimer
}
```

Layout principles:
1. Linearized — no Tabs.
2. Design tokens from web — Card borders, muted backgrounds, band colors via `getBandColorClass`.
3. From model only — never read live result store.

## Related Code Files

- Create: `apps/web/src/app/components/grading-result-print-report.tsx`
- Create: `apps/web/test/grading-result-print-report.test.tsx` if using testing-library; else pure mapper helper + node:test
- Modify: possibly export `PdfExportUiLabels` from model/export for shared typing
- Keep: model builders unchanged

## Implementation Steps

1. **TDD:** if extracting pure `listPrintSectionKeys(document)` or similar, test presence order; else RTL render with jsdom if available in web package.
2. Implement print report component with Tailwind classes matching score UI hierarchy.
3. Overall band chip/large number + criteria cards with bars.
4. Task sections for full-test; unavailable banner.
5. Essay/errors/improvedEssay blocks with hierarchy.
6. Ensure component file stays modular (<200 LOC prefer split subcomponents in same file only if needed).

## Todo

- [x] Print report component
- [x] Section tests or mapper tests
- [x] Visual structure matches AC checklist

## Success Criteria

- [x] All 4 criteria render without tabs
- [x] Optional empties produce no empty headings
- [x] Full Test overall + multi-section structure present
- [x] Uses shared band color helpers

## Risk Assessment

Component grows large — split presentational subcomponents in same file or `grading-result-print-report-sections.tsx` if >200 lines.

## TDD

Prefer pure mapping tests + minimal render smoke if jsdom present; do not block on pixel tests.
