---
phase: 6
title: "UI banners and i18n"
status: pending
priority: P1
effort: "2h"
dependencies: [2, 5]
---

# Phase 6: UI banners and i18n

## Overview

Hiển thị word-count warning banner cạnh overall score; block "Điểm mạnh & định hướng nâng cao" cho `strengthsSummary`; keys EN/VI.

## Requirements

- Functional: banner when `result.wordCountWarning` present (under vs over styling)
- Functional: strengths summary section when array length 5–7
- Functional: i18n EN + VI for banner + section title
- Non-functional: match existing Alert / Card patterns in grading UI
- Non-functional: works on single-result and Full Test nested `GradingResults`

## Architecture

- Prefer render inside `OverallBandSection` or above it in `GradingResults`
- New small components if file size approaches modularization limit:
  - `grading-word-count-warning-banner.tsx`
  - `grading-strengths-summary-section.tsx`
- i18n keys under `common.grading` or `submission.grading`:
  - `wordCountWarning.under` / `.over` with `{{count}}` `{{min}}` `{{max}}` if needed
  - `strengthsSummary.title`

FE display: use i18n from status; do not hardcode only messageVi (messageVi fallback if key missing).

## Related Code Files

- Modify: `apps/web/src/app/components/GradingResults.tsx`
- Modify: `apps/web/src/app/components/grading-results-score-sections.tsx`
- Create: banner + strengths section components (if needed)
- Modify: `apps/web/src/i18n/locales/en/common.json`
- Modify: `apps/web/src/i18n/locales/vi/common.json`
- Modify: app-flow-store / local GradingResult type only if not inferred from contracts

## Implementation Steps (TDD)

1. If web unit test harness exists for pure presenters, test visibility helpers: `shouldShowWordCountWarning(result)`, `shouldShowStrengthsSummary(result)`.
2. Wire UI + i18n.
3. Manual smoke: types compile; no runtime crash when fields absent.

## Todo

- [ ] Warning banner
- [ ] Strengths summary block
- [ ] EN/VI strings
- [ ] Typecheck web

## Success Criteria

- [ ] Absent fields → no empty sections
- [ ] Present warning → visible banner near overall
- [ ] Present strengthsSummary → 5–7 bullets + title
- [ ] Full Test still uses weighted overall from phase 5

## Risk Assessment

Low-medium UX. Keep banners non-blocking. Avoid layout shift on Full Test tabs.
