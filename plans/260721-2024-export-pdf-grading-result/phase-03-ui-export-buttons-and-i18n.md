---
title: "Phase 3: UI export buttons and i18n"
status: todo
---

# Phase 3: UI export buttons and i18n

## Overview

Add Export PDF button to single-task `GradingResults` owner views with EN/VI labels and toast feedback.

## Requirements

- [ ] `GradingResultExportButton` component: loading state, click → build → download
- [ ] Mount on single result when `shouldShowExportPdfAction` true
- [ ] Hidden when `readOnly` (shared page)
- [ ] i18n keys under `grading.exportPdf*` in en/vi `common.json`
- [ ] Success/error toasts via existing `sonner` pattern

## Related Code Files

- Create: `apps/web/src/app/components/grading-result-export-button.tsx`
- Modify: `apps/web/src/app/components/GradingResults.tsx`
- Modify: `apps/web/src/app/components/grading-results-feedback-sections.tsx` (if top bar / actions placement cleaner)
- Modify: `apps/web/src/i18n/locales/en/common.json`
- Modify: `apps/web/src/i18n/locales/vi/common.json`

## Implementation Steps

1. Add i18n keys: `exportPdf`, `exportPdfSuccess`, `exportPdfError`, `exportPdfLoading`.
2. Implement button: `useAuth` for `isSignedIn`, build single doc from props, call renderer.
3. Wire into `GradingResults` near share top bar / actions (owner only).
4. Ensure shared route remains `readOnly` → no button.
5. Optional lightweight render test if cheap; otherwise rely on pure tests + typecheck.

## Todo

- [ ] i18n EN/VI
- [ ] Button component
- [ ] GradingResults integration
- [ ] typecheck + web tests

## Success Criteria

- [ ] Owner single result shows Export PDF
- [ ] Shared read-only does not
- [ ] Click downloads without hard crash when rewrite missing

## Risk Assessment

Avoid blocking main thread too long: keep dynamic import + show loading on button.
