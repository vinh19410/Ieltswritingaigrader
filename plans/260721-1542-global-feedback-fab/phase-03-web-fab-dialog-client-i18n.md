---
title: "Phase 3: Web FAB dialog client i18n"
status: todo
---

# Phase 3: Web FAB dialog client i18n

## Overview

Build reusable mini extended FAB + accessible feedback dialog, `submitFeedback` API client helper, TanStack mutation with pending/disable, sonner toasts, and vi/en i18n strings. Component must not navigate or reset essay state.

## Requirements

- [x] Mini extended FAB: `MessageSquarePlus` (or closest lucide) + `Góp ý` label, pill shape, primary/neutral styling, focus ring, ~24px bottom-right + safe-area
- [x] `z-index` below dialogs (`z-50`) — e.g. `z-40` or lower consistent with existing fixed UI
- [x] Dialog uses existing `Dialog` primitive; fields: type select/radio, message textarea, optional allowContact checkbox
- [x] Client validation mirrors contracts (min 10 / max 1000); submit disabled until valid
- [x] Mutation pending disables submit; success closes/resets + success toast; error keeps values + error toast
- [x] Context: current pathname (no query), locale, `__APP_VERSION__`
- [x] i18n keys in `en/common.json` and `vi/common.json`
- [x] Unit tests for pure validation/visibility helpers if extracted

## Related Code Files

- Create: `apps/web/src/app/components/global-feedback-fab.tsx` (or split fab + dialog if >200 lines)
- Create: `apps/web/src/app/components/global-feedback-form.tsx` (if split)
- Create: `apps/web/src/app/feedback-visibility.ts` + test (optional pure helpers)
- Create: `apps/web/test/feedback-form-validation.test.ts` or similar
- Modify: `apps/web/src/app/api-client.ts` — `submitFeedback(body)`
- Modify: `apps/web/src/i18n/locales/en/common.json`
- Modify: `apps/web/src/i18n/locales/vi/common.json`

## Implementation Steps (TDD)

1. Add pure validation helper tests (message length, type enum) if not relying solely on Zod client-side.
2. Implement `submitFeedback` in api-client (auth POST JSON, throw on non-ok).
3. Implement FAB + Dialog form with `useMutation`, local state, sonner toasts.
4. Wire i18n keys: fab label, dialog title, type labels, placeholders, validation errors, success (`Cảm ơn bạn đã góp ý!` / EN equivalent), error/retry.
5. Keep component self-contained for mounting in shell/fullscreen in phase 4.
6. Run web unit tests + typecheck for touched files.

## UX details

- Type options: bug, improvement, grading_experience, other (i18n labels).
- Message textarea required; show remaining/limit only if cheap with existing patterns — optional.
- `allowContact` default unchecked; label like “Có thể liên hệ tôi qua tài khoản” / EN.
- Do not use `window.location` navigation on success.

## Todo

- [x] Validation helper tests
- [x] api-client submitFeedback
- [x] FAB + dialog components
- [x] i18n en/vi
- [x] Web tests/typecheck green

## Success Criteria

- [x] Form usable without route change
- [x] Pending/success/error states match acceptance criteria
- [x] No essay/grading payload in request body
- [x] Strings localized vi/en

## Risk Assessment

- Dialog open during grading overlay: phase 4 may hide FAB when overlay active; component itself should still be safe if parent unmounts.
- File length: split if >200 LOC.
