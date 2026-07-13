---
phase: 4
title: "Render And Verify Four Paragraph Results"
status: completed
priority: P1
effort: "3h"
dependencies: [3]
---

# Phase 4: Render And Verify Four Paragraph Results

## Context Links

- [Plan](./plan.md)
- Rewrite component: `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx`
- Cache display model: `apps/web/src/app/components/grading-rewrite-section-display-model.ts`
- Highlight helper: `apps/web/src/app/components/grading-collocation-highlight-segments.ts`

## Overview

Make frontend cache availability honor the shared structural invariant and render the canonical rewrite as four separate paragraph elements without visible headings. Complete workspace verification, local review, and minor docs sync.

## Requirements

- Functional: cached invalid structure never suppresses endpoint refetch.
- Functional: valid rewrite renders exactly four `<p>` elements; collocation highlighting remains correct inside each paragraph.
- Functional: do not render introduction/overview/body/conclusion headings.
- Non-functional: keep `GradingResults`, API client, and public rewrite response shape unchanged; no new dependency.

## Architecture

```text
fullEssayRewrite string
  -> shared split helper
  -> cache availability / endpoint refresh decision
  -> four paragraphs
  -> highlight each paragraph independently
  -> four <p> elements, no headings
```

## File Inventory

| Action | File | Test impact |
| --- | --- | --- |
| Modify | `apps/web/src/app/components/grading-rewrite-section-display-model.ts` | Invalid cache triggers fetch |
| Modify | `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx` | Four paragraph elements |
| Modify | `apps/web/test/grading-rewrite-section-display-model.test.ts` | Cache cases |
| Add | `apps/web/test/grading-full-essay-rewrite-section.test.tsx` | Focused pure renderer SSR test |
| Modify | `docs/codebase-summary.md` | User-visible behavior |
| Modify | `docs/system-architecture.md` | Generation/cache data flow |
| Modify | `docs/project-changelog.md` | User-visible rewrite/replay change |

## Test Scenario Matrix

| Scenario | Expected |
| --- | --- |
| Cached 1/3/5-paragraph rewrite with complete metadata | Not replayable; endpoint fetch enabled |
| Valid four-paragraph cache | Replayable; no unnecessary fetch |
| Four paragraphs with collocations | Four `<p>`, marks remain within paragraph text |
| Valid rewrite | No paragraph heading labels in markup |
| Full workspace | Typecheck/build green |

## Implementation Steps

1. Add RED display-model cases proving invalid cached structure cannot set `hasCompleteCachedMetadata` or disable fetching.
2. Extract/export a pure paragraph renderer and server-render only that boundary; count exactly four direct paragraph elements and no heading labels, excluding card/loading/collocation-list markup.
3. Reuse the shared split helper in cache availability and the pure renderer; map paragraphs and call the existing highlight segment helper per paragraph.
4. Preserve current card title, score summary, collocation list, loading/error states, and shared `GradingResults` integration.
5. Run focused and broad gates; use code review for Important/Critical findings before any PR step.
6. Update architecture, codebase summary, and changelog only after behavior is implemented and verified.

## Tests Before

- RED invalid-cache and four-element SSR tests.

## Refactor

- Replace the single `whitespace-pre-line` paragraph with a four-paragraph container; do not add labels.

## Tests After

- Confirm highlighting, valid cache reuse, invalid cache refresh, and no heading regression.

## Regression Gate

```bash
pnpm --filter @writebuddy/contracts build
pnpm --filter @writebuddy/api exec node --import tsx --test \
  ../../apps/web/test/grading-collocation-highlight-segments.test.ts \
  ../../apps/web/test/grading-rewrite-section-display-model.test.ts \
  ../../apps/web/test/grading-full-essay-rewrite-section.test.tsx
pnpm run typecheck
pnpm run check
```

## Todo

- [x] RED web cache/render tests fail correctly.
- [x] Four paragraphs render without headings and with highlighting.
- [x] Focused/broad checks and docs sync complete.

## Success Criteria

- [x] Every valid improved essay is four semantic paragraph elements.
- [x] Invalid cached structure regenerates instead of being replayed.
- [x] Tests, typecheck, build, and code review are green.

## Verification Evidence

- Prior reviewed run: focused 50/50, full web 42/42, API grading 76/76, eval 19/19, workspace 8/8.
- Historical PR: https://github.com/vinh19410/Ieltswritingaigrader/pull/29 — merged into the dependency branch, not `main`.
- Corrective integration on latest `main`: focused 50/50, full web 42/42, API grading 76/76, eval 19/19, workspace 8/8.
- Corrective local review: 0 Critical, 0 Important; verdict Approve.
- Corrective PR review iteration 1: 0 actionable findings.
- Corrective PR: https://github.com/vinh19410/Ieltswritingaigrader/pull/30

## Risk Assessment

- Splitting highlight text after segmentation can break phrase matches across boundaries. Mitigation: split first, then segment each validated paragraph.
- Frontend-only acceptance of invalid cache can suppress backend regeneration. Mitigation: use shared structural helper in display-model availability.

## Unresolved Questions

None.
