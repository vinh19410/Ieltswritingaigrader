# Phase 01 — Share visibility helper + dialog trigger variants

## Context links

- Parent: [plan.md](./plan.md)
- Issue: #35
- Docs: `docs/code-standards.md`, existing pure-helper tests in `apps/web/test/`

## Overview

| Field | Value |
|-------|-------|
| Date | 2026-07-20 |
| Priority | P2 |
| Implementation status | pending |
| Review status | pending |

## Key insights

- `canShareSubmission` already gates by non-empty `submissionId`
- Bottom path also needs `!readOnly`
- Two `ShareSubmissionDialog` instances need trigger styling props and unique form IDs

## Requirements

1. Pure helper `shouldShowResultShareActions({ submissionId, readOnly })` → `!readOnly && canShareSubmission(submissionId)`
2. `ShareSubmissionDialog` accepts `triggerVariant` (`outline` default | `default`) and optional `triggerClassName`
3. Replace hardcoded `share-enabled` / `share-url` IDs with `useId()`-based unique IDs
4. Unit tests for visibility helper (TDD: write tests first)

## Architecture

Keep logic in pure helpers; UI stays presentational. Dialog keeps per-instance open state; cache stays on shared query key.

## Related code files

- Modify: `apps/web/src/app/components/share-url-helpers.ts`
- Modify: `apps/web/src/app/components/share-submission-dialog.tsx`
- Create: `apps/web/test/share-result-actions-visibility.test.ts`

## Implementation steps (TDD)

1. Write failing tests for `shouldShowResultShareActions` matrix: missing id, empty id, readOnly true/false, valid id
2. Implement helper
3. Extend dialog props + useId for labels/inputs
4. Run: `pnpm --filter @writebuddy/api exec node --import tsx --test apps/web/test/share-result-actions-visibility.test.ts apps/web/test/auth-return-url-shared.test.ts`

## Todo

- [ ] Tests for visibility helper
- [ ] Implement helper
- [ ] Dialog trigger variants + instance-safe IDs

## Success criteria

- Visibility matrix covered by tests
- Default trigger styling remains outline (bottom CTA unchanged if callers omit props)
- Two mounted dialogs cannot share the same input `id` attribute

## Risk assessment

Low. Isolated pure helper + prop extension.

## Security considerations

No new share surface; still gated by existing auth/API. Do not log share tokens.

## Next steps

Phase 02 top action bar wiring.
