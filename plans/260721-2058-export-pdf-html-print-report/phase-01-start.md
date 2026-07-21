---
phase: 1
title: "Scaffold deps + capture contract tests"
status: pending
priority: P1
effort: "1h"
dependencies: []
---

# Phase 1: Scaffold deps + capture contract tests

## Overview

Add `html2canvas` dependency and freeze the capture/export public contract with failing tests that define download + dynamic-import behavior before implementation.

## Requirements

- Functional: `html2canvas` available to `apps/web` (pnpm workspace).
- Functional: unit test documents expected export entry `renderAndDownloadGradingPdf` still exported and still called with `PdfExportDocument`.
- Non-functional: do not load `html2canvas`/`jspdf` in initial app graph (dynamic import only — assert via test double later in phase 4/5).

## Architecture

Dependency only + test scaffolding. No UI change.

## Related Code Files

- Modify: `apps/web/package.json` (+ lockfile via pnpm)
- Create: `apps/web/test/grading-result-pdf-export-render.test.ts` (initially red/partial mocks)

## Implementation Steps

1. **TDD Red:** add test file that imports `renderAndDownloadGradingPdf` and asserts it is a function; optional assert filename helper behavior if exported or re-export for test.
2. `pnpm --filter @writebuddy/web add html2canvas` (or root equivalent matching monorepo pattern).
3. Confirm `@types` not required if package ships types; otherwise add types.
4. Leave renderer implementation for phase 4; phase 1 only dep + contract test skeleton.

## Todo

- [x] Add html2canvas dependency to apps/web
- [x] Add contract test skeleton for renderAndDownloadGradingPdf
- [x] pnpm install / lockfile updated

## Success Criteria

- [x] `html2canvas` listed in `apps/web` dependencies
- [x] Contract test file exists and runs (may still fail implementation steps until phase 4)
- [x] No change to model/visibility public APIs

## Risk Assessment

Lockfile churn in monorepo — use filter install; do not upgrade unrelated packages.

## TDD

- Red first on export contract if changing signature (prefer **no** signature change).
- Green after phase 4 implements capture.
