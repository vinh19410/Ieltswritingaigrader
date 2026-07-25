---
phase: 5
title: "Auto-email opt-in + stretch server PDF"
status: completed
priority: P2
effort: "1d"
dependencies: [4]
---

# Phase 5: Auto-email opt-in + stretch server PDF

## Overview

Add explicit opt-in auto-email after grading using Phase 4’s endpoint, with durable settings and server-side idempotency. Stretch server PDF remains spike-only unless Approach B cannot support auto-send.

## Requirements

- Functional: Lock settings shape:
  - `emailGradingPdf: boolean` (default `false`)
  - `emailGradingPdfPromptSeen: boolean` (default `false`)
- Functional: Extend **both** `userSettingsSchema` and `updateUserSettingsRequestSchema` + service `$set` branches.
- Functional: Settings UI toggle; first exportable result shows Enable / Not now once (`promptSeen`).
- Functional: When `emailGradingPdf===true`, after successful grade client calls Phase 4 email helper once; soft-fail toast; never fail grading UX.
- Functional: Server rejects duplicate send for same `{userId, submissionId}` (idempotency), independent of React refs (F13).
- Stretch: Spike memo only at `plans/reports/spike-server-pdf-email-2026-07-25.md` — no Chromium ship without explicit approval.
- Docs: note email PDF flow in `docs/system-architecture.md` when feature lands.

## Architecture

```text
settings.emailGradingPdf (false)
  → post-grade client effect (named handler in results / grading success path)
  → POST /grading/email-pdf (phase 4)
  → server idempotent on submissionId
```

## Related Code Files

- Modify: `packages/contracts/src/user-settings-contracts.ts` (**Phase 5 owns this file** — do not parallel with other contracts editors)
- Modify: `apps/api/src/user-settings/user-settings.service.ts` (+ tests)
- Modify: `apps/web/src/app/components/user-settings-form.tsx`
- Modify: concrete grading-success path files discovered at cook (list in PR): prefer submission detail / results route that already has `submissionId` + PDF doc builders
- Create: `plans/reports/spike-server-pdf-email-2026-07-25.md` (stretch)
- Modify: `docs/system-architecture.md`

## Implementation Steps

1. Add settings fields + defaults for existing users (`?? false`).
2. Settings toggle UI + i18n.
3. One-time prompt; persist both flags.
4. Wire post-grade auto-email; Full Test = one combined PDF email.
5. Server idempotency check before Resend.
6. Write stretch spike memo; do not implement Chromium.

## Todo

- [x] Settings contract + API + UI
- [x] Prompt + post-grade soft email
- [x] Server idempotency
- [x] Spike memo path named above

## Success Criteria

- [x] Default users never auto-emailed.
- [x] Opt-in sends at most one email per submission (client remount safe).
- [x] Toggle survives reload.
- [x] No server PDF shipped without approval evidence in spike memo.

## Risk Assessment

- User leaves page mid-render — toast “Đang gửi PDF…”; soft fail OK.
- Privacy: never accept arbitrary `to` address.
