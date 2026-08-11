---
phase: 1
title: "Branch + cherry-pick feat a5d0cc14"
status: completed
priority: P1
effort: "45m"
dependencies: []
---

# Phase 1: Branch + cherry-pick feat a5d0cc14

## Overview

Tạo feature branch từ `develop`, cherry-pick commit feature upload (`a5d0cc14`). Resolve conflict **additive** trên service + mutations — giữ GPT, thêm upload.

## Requirements

- Functional: develop branch có diff tương đương `a5d0cc14` (modulo GPT reconcile).
- Non-functional: không mất `remove-watermark-via-gpt-image-2` imports/tests.

## Architecture

```
develop
  └─ feat/<issue>-port-image-upload-from-main
       └─ cherry-pick a5d0cc14
            ├─ clean apply: controller, api-client, dialog, fields, contracts, upload tests
            └─ conflict:
                 service.ts  → keep removeWatermarkFn + add uploadImage*
                 mutations   → keep GPT toast + add uploadImageMutation
```

## Related Code Files

- Modify (expect conflict): `apps/api/src/admin/admin-writing-questions.service.ts`, `apps/web/src/app/hooks/use-admin-question-mutations.ts`
- Modify/add (expect clean): controller, contracts, api-client, form-dialog, form-fields, `admin-writing-questions.upload-image.test.ts`, `admin-question-image-upload.test.ts`, admin-questions-list if in commit

## Implementation Steps

1. `git fetch origin` && checkout `develop` latest.
2. Branch `feat/<n>-port-image-upload-from-main` (n = GH issue number).
3. `git cherry-pick a5d0cc14`.
4. If conflict on `admin-writing-questions.service.ts`:
   - Keep class fields + constructor inject `removeWatermarkFn`.
   - Keep `removeWatermark()` body using `this.removeWatermarkFn(original)` then `pipeline.uploadR2`.
   - Accept from main: `uploadImage`, `resolveUploadKey` / sanitization helpers, `mimeToExt`, `randomUUID` import, R2 key reuse rules.
   - **Do not** replace `removeWatermark` with `pipeline.removeWatermark`.
5. If conflict on `use-admin-question-mutations.ts`: keep GPT remove-watermark mutation messages/timeouts; add upload mutation + import from api-client.
6. Accept remaining files from cherry-pick as-is.
7. `git status` clean; commit completes cherry-pick (no extra behavior changes yet — fix commit is phase 2).

## Success Criteria

- [ ] Cherry-pick `a5d0cc14` completed (or equivalent tree) on feature branch from develop.
- [ ] `uploadImage` method exists alongside GPT `removeWatermarkFn`.
- [ ] Dialog no longer renders `label="Image URL"` input (from feat commit).
- [ ] `remove-watermark-via-gpt-image-2` still imported/used in service.

## Risk Assessment

- **Risk:** Taking main's entire service file deletes GPT. **Signal:** grep no `removeWatermarkFn` / no gpt-image-2 import. **Response:** restore develop half of conflict; re-apply only upload symbols from main.
