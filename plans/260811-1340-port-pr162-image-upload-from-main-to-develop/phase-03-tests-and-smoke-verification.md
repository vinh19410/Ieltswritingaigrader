---
phase: 3
title: "Tests and smoke verification"
status: completed
priority: P1
effort: "45m"
dependencies: [2]
---

# Phase 3: Tests and smoke verification

## Overview

Chạy suite upload + remove-watermark GPT + FE image-upload tests; smoke manual popup trên develop local. PR into **develop**.

## Requirements

- Backend: upload-image tests (3 key branches + failures + sanitization) pass.
- Backend: existing remove-watermark + GPT helper tests pass.
- Frontend: `admin-question-image-upload.test.ts` pass (no Image URL input; copy; upload; revert-hazard payload).
- Manual smoke on local API+web against develop DB.

## Implementation Steps

1. `pnpm --filter @writebuddy/contracts` build/typecheck if contracts changed.
2. `pnpm --filter @writebuddy/api test` — focus upload-image + remove-watermark + gpt-image-2 tests; full suite if time.
3. `pnpm --filter @writebuddy/web test` — image-upload dialog tests.
4. `pnpm run typecheck` (or workspace equivalent) for touched packages.
5. Manual (local develop):
   - Open admin question edit: no text Image URL.
   - Copy URL works when image present.
   - Upload PNG ≤10MB → preview updates; toast.
   - Before Save: remove-watermark disabled after upload.
   - Save → reload: image persists; `sourceImageUrl` cleared in DB if previously set.
   - Remove-watermark still runs GPT path (toast/log).
6. Open PR **base=`develop`**, link this plan + issue; mention "port of #162, keep #164 GPT".
7. Do **not** target main for this PR (upload already on main).

## Success Criteria

- [ ] Upload + GPT remove-watermark + FE upload tests green.
- [ ] Typecheck green for contracts/api/web.
- [ ] Manual smoke: no Image URL field; copy+upload work; pre-save guard; GPT watermark intact.
- [ ] PR opened into develop.

## Risk Assessment

- **Risk:** CI only runs on main-ish paths; develop PR may need local proof. **Signal:** CI missing web/api tests. **Response:** attach local test output in PR; ensure required checks if any exist for develop.
- **Risk:** Production already good — merging develop→main later must not reintroduce Image URL. **Signal:** future reverse-merge conflict. **Response:** when promoting develop→main, keep dialog without Image URL input (superset).
