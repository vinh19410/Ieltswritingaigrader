---
phase: 2
title: "Verify Result Rewrite Section"
status: pending
priority: P2
effort: "0.5h"
dependencies: [1]
---

# Phase 2: Verify Result Rewrite Section

## Context Links

- Plan: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260703-2114-results-rewrite-card-always-open/plan.md`
- Target component: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/grading-full-essay-rewrite-section.tsx`
- Web package: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/package.json`

## Overview

Verify the cleanup compiles and the result rewrite card matches the requested visible behavior.

## Requirements

- Functional: generated rewrite state is open by default.
- Functional: no close/open affordance remains.
- Functional: generate action still displays rewrite after success.
- Non-functional: TypeScript compile gate passes.

## Architecture

Primary gate:

```bash
pnpm --filter @writebuddy/web typecheck
```

Optional browser check when API/dev state is available:

```bash
pnpm --filter @writebuddy/web dev
```

Then reach a result with `submissionId`, generate a rewrite, and inspect the card.

## Implementation Steps

1. Run:
   ```bash
   pnpm --filter @writebuddy/web typecheck
   ```
2. Search for the removed label:
   ```bash
   rg -n "Xem bài viết đã được cải thiện một band" apps/web/src
   ```
   Expected: no matches.
3. Search target component for removed collapse imports/state:
   ```bash
   rg -n "Collapsible|ChevronDown|setOpen|open" apps/web/src/app/components/grading-full-essay-rewrite-section.tsx
   ```
   Expected: no matches tied to rewrite collapse UI.
4. If local grading state/API is available, visually check:
   - before rewrite: title inside card; generate button visible.
   - after rewrite: rewrite text visible without clicking.
   - no chevron, no trigger label, no collapse behavior.
5. Do not update docs unless implementation changes public architecture, commands, or contracts.

## Todo List

- [ ] Web typecheck passes.
- [ ] Removed label has no source matches.
- [ ] Collapse UI has no target-component matches.
- [ ] Optional browser smoke checked when state is available.

## Success Criteria

- [ ] `pnpm --filter @writebuddy/web typecheck` exits 0.
- [ ] `rg` finds no removed label in `apps/web/src`.
- [ ] Target component no longer imports or renders collapse controls for rewrite.
- [ ] Manual smoke, if available, matches the requested UI.

## Risk Assessment

- Risk: browser smoke is hard without local grading/auth state. Mitigation: compile plus source checks are sufficient for this small presentational change; run browser smoke opportunistically.

## Security Considerations

- No new sensitive data handling.
- Do not inspect or print private essay content during smoke testing.

## Next Steps

Implementation command after approval:

```bash
/ck:cook /Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/plans/260703-2114-results-rewrite-card-always-open/plan.md
```
