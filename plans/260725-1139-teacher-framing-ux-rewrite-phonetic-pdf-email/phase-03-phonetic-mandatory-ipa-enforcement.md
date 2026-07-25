---
phase: 3
title: "Phonetic mandatory IPA enforcement"
status: done
priority: P1
effort: "6h"
dependencies: [2]
---

# Phase 3: Phonetic mandatory IPA enforcement

## Overview

Keep slash-pair normalization on the shared read path. Add a **separate** strict schema for generation so English respelling is rejected without 500-ing cached vocabulary lookups (red-team F1). Depends on Phase 2.

## Requirements

- Functional: **Do not** add respelling refine to `phoneticSchema` / `tryNormalizePhonetic` (cache + vocabulary read stay fail-closed on current rules only).
- Functional: Add `strictPhoneticSchema` = normalize + empty check + respelling refine; wire **only** into generation-side collocation/vocab result schemas.
- Functional: Valid IPA `/fəˈnet.ɪk/` and multi-word IPA still pass strict schema; `/WAH-ching/` fails strict.
- Functional: When generation fails phonetic strict schema, repair prompt includes slash+IPA instruction.
- Expansion: Write read-only count query output to `plans/reports/phonetic-cache-respelling-count-2026-07-25.md` before enabling hard reject if unsure; prefer ship strict on generate immediately with cache left loose.

## Architecture

Canonical contract: `packages/contracts/src/phonetic-contracts.ts` (`normalizePhonetic` + `phoneticSchema`). Grading collocations and vocabulary already import this. Gap is content quality, not missing slashes.

User “`/**/`” = mandatory surrounding slash pair (already) + mandatory real phonetic content (this phase).

## Related Code Files

- Modify: `packages/contracts/src/phonetic-contracts.ts` (add `strictPhoneticSchema`; leave `phoneticSchema` behavior)
- Modify: `packages/contracts/src/grading-contracts.ts` / vocab generation schemas to use strict on **write/generate** only
- Modify: `packages/contracts/test/phonetic-contracts.test.ts`
- Modify: `apps/api/src/grading/grading-rewrite-prompt-builder.ts` (phonetic repair hint) — after Phase 2 lands
- Test: generation path rejects respelling; vocabulary cache read of legacy respelling still does not 500 solely due to this phase

## Implementation Steps

1. Implement `looksLikeEnglishRespelling` + `strictPhoneticSchema`.
2. Point generation schemas at strict; keep cache/read on loose `tryNormalizePhonetic` / existing cache schema.
3. Unit matrix for both schemas.
4. Phonetic repair hint in rewrite prompt (coordinate with Phase 2 prompt builder).
5. Optional: dry-run count report file named above.
6. Run contracts + API focused tests; confirm `vocabulary.service` cached path unchanged.

## Todo

- [x] Respelling refine — added as separate `strictPhoneticSchema` (generation-only); `phoneticSchema` itself unchanged
- [x] Contract tests matrix
- [x] Repair prompt phonetic hint
- [x] Cache/read path smoke

## Success Criteria

- [x] `/WAH-ching/`-style values fail schema; `/fəˈnet.ɪk/` passes.
- [x] Missing/empty phonetic still fails.
- [x] Repair path mentions slash-wrapped IPA when phonetic invalid.
- [x] No regression in issue-63 normalization tests.

## Risk Assessment

- Over-strict heuristics — prefer respelling detect over full IPA allowlist.
- **Critical:** never tighten shared `phoneticSchema` used by vocabulary cache (verified fail-closed at `vocabulary.service.ts`).
