# Phase 03 — i18n, typecheck, validation

## Context links

- Parent: [plan.md](./plan.md)
- Depends on: Phase 01–02

## Overview

| Field | Value |
|-------|-------|
| Date | 2026-07-20 |
| Priority | P2 |
| Implementation status | pending |
| Review status | pending |

## Requirements

1. Add EN/VI heading string for top bar under `grading` in `common.json` (e.g. `grading.resultsTitle`)
2. Run web unit tests for share helpers
3. Run `@writebuddy/web` typecheck
4. Smoke-check caller paths mentally: results, submission detail, full-test, shared readOnly

## Related code files

- Modify: `apps/web/src/i18n/locales/en/common.json`
- Modify: `apps/web/src/i18n/locales/vi/common.json`

## Implementation steps

1. Add `resultsTitle` keys EN/VI
2. `pnpm --filter @writebuddy/api exec node --import tsx --test apps/web/test/share-result-actions-visibility.test.ts apps/web/test/auth-return-url-shared.test.ts`
3. `pnpm --filter @writebuddy/web typecheck`
4. Mark plan phases complete

## Success criteria

- No missing i18n keys for new heading
- Typecheck clean
- Unit tests pass

## Risk assessment

Low.

## Security considerations

None beyond existing share privacy copy.

## Next steps

Code review → ship beta.
