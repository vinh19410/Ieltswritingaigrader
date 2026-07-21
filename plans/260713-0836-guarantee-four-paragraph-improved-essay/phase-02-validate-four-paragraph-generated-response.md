---
phase: 2
title: "Validate Four Paragraph Generated Response"
status: completed
priority: P1
effort: "3h"
dependencies: [1]
---

# Phase 2: Validate Four Paragraph Generated Response

## Context Links

- [Plan](./plan.md)
- Current prompt: `apps/api/src/grading/grading-rewrite-prompt-builder.ts`
- Current parser: `apps/api/src/grading/grading-generated-rewrite-response.ts`
- Public contract: `packages/contracts/src/grading-contracts.ts`

## Overview

Move fresh model generation from a paragraph-delimited scalar to an internal exact-length four-item role/content structure. Canonicalize only after task-aware validation and keep the external `fullEssayRewrite` response unchanged.

## Requirements

- Functional: generated payload has exactly four `{ role, content }` items and the exact role sequence for the essay task.
- Functional: trim each content item; reject empty items, internal blank-line separators, and visible role-heading prefixes.
- Functional: join valid content with exactly `\n\n`; run collocation matching on the joined essay and preserve #23/current word-count metadata behavior.
- Non-functional: reuse the generated integer-score schema established by #23; do not tighten legacy-friendly public rewrite schemas.

## Architecture

```text
OpenAI JSON { paragraphs: [{ role, content }] x4, collocations, generated score metadata }
  -> internal schema validation using essay.task
  -> canonical paragraph helper
  -> fullEssayRewrite = paragraphs.join("\n\n")
  -> collocation validation on joined string
  -> existing public GradingRewriteResponse
```

## File Inventory

| Action | File | Test impact |
| --- | --- | --- |
| Create | `packages/contracts/src/improved-essay-paragraph-structure.ts` | Direct string split/join cases |
| Create | `packages/contracts/test/improved-essay-paragraph-structure.test.ts` | 3/4/5, empty, CRLF, nested blank lines |
| Modify | `packages/contracts/src/index.ts` | Export helper |
| Modify | `apps/api/src/grading/grading-rewrite-prompt-builder.ts` | Task order/payload assertions |
| Modify | `apps/api/src/grading/grading-generated-rewrite-response.ts` | Internal schema/join/collocation assertions |
| Create or extend | `apps/api/src/grading/grading-generated-rewrite-response.test.ts` | Parser acceptance/rejection |
| Read-only | `packages/contracts/src/grading-contracts.ts` | Public scalar stays compatible |

## Test Scenario Matrix

| Scenario | Expected |
| --- | --- |
| Four non-empty items with expected roles | Canonical joined content accepted |
| 3 or 5 items | Reject before service persistence |
| Whitespace-only item | Reject |
| Item contains blank line | Reject because it would create extra paragraphs |
| Role order does not match Task 1/Task 2 | Reject |
| Content begins with a role heading label | Reject |
| Old model payload with scalar only | Reject for fresh generation |
| Task 1/Task 2 prompt | Correct ordered array and no heading instruction |
| Collocation absent from joined essay | Reject |
| Public response with scalar string | Still parses |

## Implementation Steps

1. Write failing helper and parser/prompt tests first.
2. Add shared split/join helpers returning a four-string tuple or `null`; normalize CRLF and whitespace-only blank separators without collapsing single newlines inside a paragraph.
3. Update prompt JSON example to role/content items, state the exact task-specific role sequence, content only, no headings.
4. Pass `essay.task` into generated-response parsing and validate roles, content, and the score-generation contract from #23.
5. Join validated content, then preserve current collocation normalization, score derivation, word-count metadata behavior, and public result mapping.

## Tests Before

- Add RED cases for 3/5 items, empty item, internal blank line, wrong role order, visible role heading, legacy scalar model payload, and both task sequences.

## Refactor

- Introduce shared structural helper and replace scalar parsing only in the model-generation boundary.

## Tests After

- Confirm canonical separators, collocation matching on joined text, and public scalar compatibility.

## Regression Gate

```bash
pnpm --filter @writebuddy/contracts build
pnpm --filter @writebuddy/api exec node --import tsx --test ../../packages/contracts/test/improved-essay-paragraph-structure.test.ts
pnpm --filter @writebuddy/api exec node --import tsx --test src/grading/grading-generated-rewrite-response.test.ts
```

## Todo

- [x] RED structural and prompt tests fail for expected reasons.
- [x] Helper and internal parser make tests green.
- [x] #23 score contract assertions remain green.

## Success Criteria

- [x] Fresh generation cannot produce fewer/more than four persisted paragraphs.
- [x] Public rewrite contract remains `fullEssayRewrite: string`.

## Risk Assessment

- Shared helper semantics drift across API/web. Mitigation: one exported implementation with direct tests.
- #25 parser accidentally restores legacy score validation. Mitigation: integrate only after #23 and reuse its generated-score boundary.

## Unresolved Questions

None.
