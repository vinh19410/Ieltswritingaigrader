---
phase: 2
title: "Cherry-pick fix 832ffa9a + GPT reconcile check"
status: completed
priority: P1
effort: "30m"
dependencies: [1]
---

# Phase 2: Cherry-pick fix 832ffa9a + GPT reconcile check

## Overview

Cherry-pick follow-up fix đóng pre-save remove-watermark window sau manual upload. Xác nhận contracts `sourceImageUrl: null` + FE `didManualUpload` đầy đủ trên develop.

## Requirements

- Functional: sau upload manual (edit), remove-watermark disabled until Save; Save PATCH includes `sourceImageUrl: null` only when `didManualUpload`.
- Contracts: `adminWritingQuestionUpdateSchema` accepts clear-only `sourceImageUrl: z.null().optional()` (main pattern — not arbitrary URL write).
- GPT path untouched.

## Architecture

`832ffa9a` touches primarily:
- `admin-question-form-dialog.tsx` — `didManualUpload` disable remove-watermark
- contracts — sourceImageUrl null
- FE + API upload tests

On develop after phase 1, this pick should be mostly clean; re-check dialog still wires GPT remove-watermark button + disable flags.

## Related Code Files

- Modify: `apps/web/src/app/components/admin-question-form-dialog.tsx`
- Modify: `packages/contracts/src/admin-writing-questions-contracts.ts`
- Modify: `apps/api/src/admin/admin-writing-questions.upload-image.test.ts`
- Modify: `apps/web/src/app/components/admin-question-image-upload.test.ts`

## Implementation Steps

1. `git cherry-pick 832ffa9a`.
2. Resolve any leftover conflicts (prefer main for upload/guard; keep develop GPT-only bits if any).
3. Grep checklist:
   - `didManualUpload` in dialog
   - `sourceImageUrl: null` in `toUpdatePayload` path
   - `removeWatermarkDisabled={... didManualUpload}`
   - contracts `sourceImageUrl: z.null().optional()` (or equivalent clear-only)
4. Confirm service still logs/uses GPT model for remove-watermark.
5. No manual scope creep.

## Success Criteria

- [ ] `832ffa9a` applied on branch.
- [ ] Pre-save guard present (button disabled when `didManualUpload`).
- [ ] Update payload can send `sourceImageUrl: null` after manual upload.
- [ ] GPT remove-watermark path still present.

## Risk Assessment

- **Risk:** Skip fix commit → admin uploads then clicks remove-watermark before Save → GPT downloads YouPass `sourceImageUrl` → overwrites R2 admin image (silent + costly). **Signal:** remove-watermark enabled immediately after upload without Save. **Response:** re-apply 832ffa9a; add/keep FE test for disable + `sourceImageUrl: null` on submit.
