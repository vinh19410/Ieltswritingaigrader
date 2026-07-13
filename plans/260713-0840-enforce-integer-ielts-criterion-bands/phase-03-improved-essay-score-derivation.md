---
phase: 3
title: "Improved Essay Score Derivation"
status: completed
priority: P1
effort: "4h"
dependencies: [1, 2]
---

# Phase 3: Improved Essay Score Derivation

## Overview

Enforce integer upgraded criteria for fresh rewrites while keeping cached legacy `.5` score metadata replayable and deriving upgraded overall in backend code.

## Context Links

- `apps/api/src/grading/grading-rewrite-prompt-builder.ts:24` requests half-band upgraded criteria.
- `apps/api/src/grading/grading-generated-rewrite-response.ts:40` validates fresh model output through the public rewrite schema.
- `apps/api/src/grading/grading-generated-rewrite-response.ts:68` clamps criteria and `:77` derives overall.
- `apps/api/src/grading/grading-rewrite-score-metadata.ts:5` accepts half-band cached values; this must remain for legacy replay.

## Requirements

- Fresh generated upgraded criteria are integer `4..9` before any floor clamp.
- Clamp-to-original behavior remains; for a legacy `.5` original floor, fresh generation uses `Math.ceil(originalBand)` as the minimum integer floor without mutating the stored original score.
- Upgraded overall is derived after final normalized upgraded criteria.
- Existing cached `.5` upgraded criteria remain readable and unchanged unless current cache-repair rules already require regeneration.

## Related Code Files

| Action | File | Purpose |
|---|---|---|
| Modify | `apps/api/src/grading/grading-generated-rewrite-response.ts` | Use generated rewrite schema and shared overall calculation. |
| Modify | `apps/api/src/grading/grading-rewrite-score-metadata.ts` | Separate generated integer checks from legacy cache checks/floor extraction. |
| Modify | `apps/api/src/grading/grading-rewrite-prompt-builder.ts` | Request integer upgraded criteria and integer examples. |
| Modify | `apps/api/src/grading/grading-rewrite.service.ts` | Preserve legacy cache behavior while persisting derived fresh metadata. |
| Modify | `apps/api/src/submissions/submission-rewrite-cache.ts` | Keep submission-detail replay from applying fresh integer floor rules to legacy `.5` metadata. |
| Modify | rewrite score/service tests | Fresh, cached, clamp, and overall cases. |

## Tests Before

1. Add generated rewrite parser test rejecting `.5` upgraded criteria.
2. Add legacy cached rewrite test accepting/replaying `.5` criteria unchanged.
3. Add clamp test where original legacy floor is `.5`; verify fresh generated result is not silently converted to `.5`.
4. Assert prompt no longer requests half-band upgraded criteria.

## Refactor

1. Validate fresh OpenAI rewrite output with generated integer upgraded-band schema.
2. Keep cache-shape validation legacy-compatible; do not run generated validation on persisted history.
3. Define explicit integer-preserving floor policy for legacy originals: ceil only the temporary comparison floor, never the generated output or stored legacy criteria.
4. Derive upgraded overall from the final persisted/returned upgraded criteria.

## Tests After

- Fresh rewrite integer scores and derived overall persist and replay, including `6.5` legacy original floor -> minimum fresh upgraded score `7`.
- Invalid `.5` fresh output produces validation failure, not rounded output.
- Complete legacy cached rewrite with `.5` upgraded scores stays readable.
- Submission-detail replay returns legacy `.5` upgraded criteria unchanged.
- New response contract remains compatible with issue #25 branch expectations.

## Regression Gate

- `pnpm --filter @writebuddy/api test:grading`
- `pnpm --filter @writebuddy/api typecheck`
- `pnpm --filter @writebuddy/contracts build`

## Risks and Rollback

- Risk: current `Math.max` floor can reintroduce `.5` when legacy original is `.5`. Mitigation: explicit integer-preserving policy and dedicated test before implementation.
- Risk: changing public rewrite schema breaks caches. Mitigation: generated-only schema; keep public/cache schema legacy-compatible.
- Rollback: revert fresh parser/prompt consumers without migrating or rewriting stored cache data.

## Success Criteria

- [x] Fresh upgraded criteria are integers and overall is derived.
- [x] Legacy `.5` rewrite metadata remains readable and unchanged.
- [x] Contract is stable enough for issue #25 to use this PR as base.

## Open Questions

None.
