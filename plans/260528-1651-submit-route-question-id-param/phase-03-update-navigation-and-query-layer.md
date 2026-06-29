---
phase: 3
title: "Update navigation and query layer"
status: pending
priority: P2
effort: "30m"
dependencies: [2]
---

# Phase 3: Update navigation and query layer

## Overview

Update all navigation calls that point to `/submit` to include the question ID param. Update auth redirect returnUrl to include the question ID.

## Related Code Files

- Modify: `apps/web/src/routes/_app/questions.tsx` (navigate to `/submit/$questionId`)
- Modify: `apps/web/src/app/components/EssaySubmission.tsx` (if "choose different question" navigates back)
- Modify: any other file referencing `to: "/submit"` or `returnUrl: "/submit"`

## Implementation Steps

1. In `questions.tsx`: change `navigate({ to: "/submit" })` → `navigate({ to: "/submit/$questionId", params: { questionId: question.id } })`.
2. In `submit.$questionId.tsx`: update auth redirect `returnUrl` to include current `questionId` param: `/submit/${questionId}`.
3. Grep for any remaining `"/submit"` string references and update them.
4. Run typecheck: `pnpm run typecheck`.

## Success Criteria

- [ ] Selecting a question navigates to `/submit/<question-id>`
- [ ] Auth redirect preserves the question ID in returnUrl
- [ ] No remaining hardcoded `/submit` without param (except `/submit/custom` if applicable)
- [ ] `pnpm run typecheck` passes
