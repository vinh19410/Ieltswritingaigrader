---
phase: 1
title: "Shared PDF document model + contracts"
status: pending
priority: P1
effort: "6h"
dependencies: []
---

# Phase 1: Shared PDF document model + contracts

## Overview

Đưa `PdfExportDocument` (và builders tối thiểu) thành contract/shared module dùng được từ API + web. Thêm request/response schemas cho ensure/download PDF và email-without-file.

## Context Links

- Current model: `apps/web/src/app/components/grading-result-pdf-export-model.ts`
- Email contracts: `packages/contracts/src/grading-email-contracts.ts`
- Scout: `plans/reports/scout-2026-07-25-server-pdf-pipeline.md`

## Requirements

- Functional: shared types for PDF document + new API DTOs; web still builds documents locally until phase 5 removes client render
- Non-functional: no runtime React in contracts package; builders stay pure TS

## Architecture

- Prefer `packages/contracts` Zod types for wire DTOs
- Move pure `PdfExportDocument` types + pure builders into `packages/contracts` **or** new `packages/pdf-document` if contracts would pull UI-ish helpers — choose contracts if builders stay dependency-free
- Export from package index; update web imports

## Related Code Files

- Modify: `packages/contracts/src/grading-email-contracts.ts`
- Create: `packages/contracts/src/grading-pdf-contracts.ts` (ensure/download DTOs)
- Modify: `packages/contracts/src/index.ts`
- Modify/Create tests under `packages/contracts/test/`
- Modify: web imports of pdf-export-model (re-export shim OK)

## Implementation Steps

1. Extract `PdfExportDocument` + related types to contracts/shared pure module.
2. Add schemas: `ensureGradingPdfRequestSchema`, `gradingPdfArtifactSchema`, `emailGradingPdfRequestSchema` (JSON, no file).
3. Keep legacy multipart response type until phase 4 deletes upload path; mark deprecated in comments only (no plan IDs).
4. Add contract unit tests for new schemas.
5. Re-export; fix web type imports; typecheck contracts + web.

## Success Criteria

- [ ] API and web can import the same document type without copying.
- [ ] New email/ensure schemas reject missing scope id.
- [ ] `pnpm --filter @writebuddy/contracts` tests + typecheck pass.

## Risk Assessment

- Moving too much UI helper into contracts → keep builders pure; leave React print report on web until deleted.

## Security Considerations

- No secrets in contracts; scope ids are opaque strings validated as ObjectId later on API.
