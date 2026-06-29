---
title: "Replace Vocabulary Panel with Collocation Suggestions Panel"
description: "Replace manual vocabulary lookup panel with AI-powered collocation suggestions that auto-load by question topic."
status: pending
priority: P2
branch: "main"
tags: ["frontend", "api", "ux"]
blockedBy: []
blocks: []
created: "2026-06-08T13:49:55.384Z"
createdBy: "ck:plan"
source: skill
---

# Replace Vocabulary Panel with Collocation Suggestions Panel

## Overview

The right panel in `EssaySubmission.tsx` currently shows a manual vocabulary lookup (`VocabularyPanel`). This requires users to think of a word → type → press search, interrupting writing flow. Replace it with a panel that auto-fetches topic-relevant collocations when a question is selected.

Pattern mirrors `WritingGuidePanel` (left panel): auto-fetch by questionId, MongoDB cache, OpenAI generation, loading skeleton, static fallback when no question selected.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Contracts](./phase-01-contracts.md) | Pending |
| 2 | [API Endpoint](./phase-02-api-endpoint.md) | Pending |
| 3 | [Frontend Replacement](./phase-03-frontend-replacement.md) | Pending |

## Dependencies

- Phase 2 blocked by Phase 1 (contracts must exist before API uses them)
- Phase 3 blocked by Phase 2 (frontend calls the new endpoint)

## Key Files

```
packages/contracts/src/collocation-contracts.ts                     NEW
packages/contracts/src/index.ts                                     modify — add export
apps/api/src/writing-questions/collocation.service.ts               NEW
apps/api/src/writing-questions/writing-questions.controller.ts      modify — add GET route
apps/api/src/writing-questions/writing-questions.module.ts          modify — register service
apps/web/src/app/components/essay-submission/collocation-suggestions-panel.tsx  NEW
apps/web/src/app/components/essay-submission/vocabulary-panel.tsx   DELETE
apps/web/src/app/components/essay-submission/vocabulary-result-display.tsx      DELETE
apps/web/src/app/server-state-query-options.ts                      modify — add queryOptions
apps/web/src/app/api-client.ts                                      modify — add fetch fn, remove lookupVocabulary
apps/web/src/app/components/EssaySubmission.tsx                     modify — swap panel + pass question prop
```
