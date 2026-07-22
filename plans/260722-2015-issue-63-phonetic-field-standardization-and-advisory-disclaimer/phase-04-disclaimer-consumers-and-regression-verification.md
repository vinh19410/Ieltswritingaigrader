---
phase: 4
title: "Disclaimer consumers, docs, and regression verification"
status: completed
priority: P1
effort: "2h"
dependencies: [1, 2, 3]
---

# Phase 4: Disclaimer consumers, docs, and regression verification

## Context Links

- Approved wording: https://github.com/vinh19410/Ieltswritingaigrader/issues/63
- Web locale source: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/web/src/i18n/locales/`
- PDF model: `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/web/src/app/components/grading-result-pdf-export-model.ts`

## Overview

Apply the approved disclaimer everywhere it represents grading reliability, update English equivalents/fallbacks without AI wording, sync durable docs, and run exhaustive search/test/build gates.

## Requirements

- Vietnamese user-facing disclaimer is exact, including punctuation.
- Score display, PDF locale, Terms, and PDF fallback carry the same meaning and never mention AI as the source.
- English PDF/fallback uses an equivalent advisory-only sentence.
- Tests prevent the old Vietnamese/English copies from returning.
- Runtime search contains no legacy vocabulary field access; the isolated migration adapter/tests are the only explicit maintenance exception.

## Architecture

i18n remains the normal UI/PDF source; hard-coded PDF fallback must match its semantics. Terms is synchronized because it expresses the same result-accuracy limitation. No shared copy abstraction is introduced unless an existing boundary already supports it.

## File Inventory

| Action | Absolute file | Change | Test impact |
|---|---|---|---|
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/web/src/i18n/locales/vi/common.json` | Exact score/PDF disclaimer | Web tests/build |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/web/src/i18n/locales/en/common.json` | Equivalent PDF disclaimer | Web tests/build |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/web/src/routes/terms.tsx` | Exact Vietnamese disclaimer | Route/build |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/web/src/app/components/grading-result-pdf-export-model.ts` | Advisory-only fallback | Existing PDF tests |
| Create | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/web/test/grading-advisory-disclaimer.test.ts` | Copy/search guard | Web test command |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/web/src/app/components/grading-result-pdf-export-model.test.ts` | Direct single/full fallback assertions | Fallback regression |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/web/test/grading-result-pdf-export-render.test.ts` | Fallback expectation if applicable | Existing regression |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/apps/web/test/grading-result-print-report.test.tsx` | Disclaimer rendering expectation if applicable | Existing regression |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/docs/codebase-summary.md` | Canonical contract/runtime behavior | Docs review |
| Modify | `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-codex-feat-issue-63-phonetic-standardization/docs/system-architecture.md` | Data flow and migration boundary | Docs review |

## Dependency Map

Consumes the canonical behavior delivered by Phases 1-3. Final full-suite/search gate blocks review and ship.

## Tests Before

1. Add a focused test that reads relevant locale/Terms/fallback sources and fails on old copy or missing approved wording.
2. Add/adjust PDF model tests for the advisory-only fallback.
3. Record the runtime legacy-field search command and confirm current failure.
4. Cover both direct PDF builder fallbacks without passing a disclaimer override.

## Refactor

1. Update Vietnamese score/PDF/Terms wording exactly.
2. Update English PDF locale and fallback with equivalent meaning.
3. Sync architecture/codebase docs with the canonical contract and one-time migration.
4. Do not add UI redesign or unrelated legal copy changes.

## Tests After

| Scenario | Expected |
|---|---|
| result score disclaimer | exact approved Vietnamese sentence |
| exported PDF with locale | approved Vietnamese/equivalent English copy |
| PDF without passed disclaimer (single/full) | advisory-only fallback without AI wording |
| Terms | exact approved Vietnamese sentence plus existing accuracy limitation only if non-duplicative |
| active source search | no runtime legacy field/prompt/test fixture references |
| canonical search | vocabulary and grading consumers use `phonetic` |

## Implementation Steps

1. Write copy/search regression test.
2. Update locale, Terms, and PDF fallback.
3. Update durable docs after source behavior is verified.
4. Run focused suites, typecheck/build, then full CI command.
5. Re-run repository searches excluding plan/history and isolated migration artifacts.

## Todo

- [x] Approved disclaimer exact on all Vietnamese grading surfaces.
- [x] English/fallback copy no longer mentions AI.
- [x] Both direct PDF fallback builders have regression coverage.
- [x] Architecture and rollout docs match code.
- [x] Focused and full validation pass.
- [x] Active runtime search is clean.

## Regression Gate

```bash
pnpm --filter @writebuddy/contracts test
pnpm --filter @writebuddy/api test:grading
pnpm --filter @writebuddy/api test
pnpm --filter @writebuddy/web test
pnpm run typecheck
pnpm run test:ci
```

## Success Criteria

- [x] All eight plan acceptance criteria are evidenced by source, tests, or migration dry-run behavior.
- [x] No failing test/build/typecheck is hidden.
- [x] Docs impact: major; operator and architecture surfaces are synchronized.

## Risk Assessment

- Copy can diverge across locale/fallback/Terms; guard all known consumers.
- `develop` merge has no automatic deploy/check workflow; local full CI evidence is required before merge.

## Security Considerations

No new data exposure. Ensure docs/tests contain no environment values, Mongo URIs, tokens, or production document contents.
