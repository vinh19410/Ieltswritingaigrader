---
title: "fix-inline-annotation-empty-errors-banner"
description: "Issue #257: results page shows the misleading 'Chưa khớp được chú thích inline trong bài' banner when the graded essay carries zero error annotations"
status: completed
priority: P1
effort: "2h"
tags: [bug, web, grading-results]
created: 2026-08-29
---

# fix-inline-annotation-empty-errors-banner

## Overview

Issue #257 (prod post-test v0.0.58, band 9.0 Task 1 essay): the "Bài viết có chú thích" card shows the warning banner `grading.noMatchedAnnotations` ("Chưa khớp được chú thích inline trong bài.") even though nothing failed to match. Root cause: `AnnotatedEssaySection` renders the banner whenever `model.matchedCount === 0`, and `matchedCount` is also 0 when the API ships `errors: []` — which happens for a clean essay (model returns zero errors) or when server-side quote alignment (`alignGrammarErrorsToEssay`, `apps/api/src/grading/grading.service.ts:274`) drops every paraphrased quote. The schema allows empty errors (`packages/contracts/src/grading-contracts.ts:323` — `z.array(grammarErrorSchema)`, no min). The banner conflates "no annotations exist" with "annotations failed to match".

Repro evidence trail (why `errors: []` is the only consistent explanation): server alignment replaces every shipped `example.text` with a verbatim span of `essay.content` and drops unmatched examples; the web results page matches those examples against the identical content it submitted (`revisionEssayContent` is set from the same payload string in `EssaySubmission.buildEssayPayload`, `apps/web/src/app/components/EssaySubmission.tsx:164-179`; audited all other render surfaces — submission detail, shared view, full-test — all use server-echoed content). With identical content and non-empty shipped errors, client matching is deterministic and cannot yield 0 matches. Therefore `matchedCount === 0` on prod implies zero items shipped.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Distinguish "essay has no error annotations" from "annotations failed to match" in the annotated-essay card | P1 |
| 2 | Show a neutral no-errors state instead of the mismatch warning when zero annotations were shipped | P1 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Repro-first fix of annotated-essay empty state](./phase-01-annotated-essay-empty-state.md) | Pending |

## Success Criteria

- [ ] Component test reproduces the bug: with `errors: []`, the warning banner text `noMatchedAnnotations` must NOT render (fails before fix, passes after)
- [ ] Component test keeps the warning banner when annotations exist but none match the content (legacy/edge case preserved)
- [ ] `AnnotatedEssaySection` renders a neutral no-errors message (new i18n key `grading.noErrorAnnotations`, vi + en; neutral wording covering both zero-error producers) when `model.items.length === 0`
- [ ] Test asserts the new key exists in the real locale files (vi + en), not only inline stub resources
- [ ] No change to server API contracts or matching logic; web-only display fix
- [ ] `pnpm --filter @writebuddy/web test` and `pnpm run typecheck` pass

## Constraints

- Bugfix route, web display layer only; do not touch quote-alignment logic or API response shape (public contracts preserved).
- User requirement: bug must be reproduced by a failing test before the fix lands.
