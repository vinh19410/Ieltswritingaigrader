---
title: "Sample Essay Background Prefetch"
description: "Prefetch sample essay in background on page mount so toggle feels instant when data is already cached"
status: completed
priority: P2
branch: "develop"
tags: ["sample-essay", "ux", "performance"]
blockedBy: []
blocks: []
created: "2026-06-29T02:01:47.112Z"
createdBy: "ck:plan"
source: skill
---

# Sample Essay Background Prefetch

## Overview

When a user opens the submission page for a real question, silently prefetch the sample essay in the background via `queryClient.prefetchQuery`. If the user toggles sample mode before the prefetch finishes, the existing loading state shows as before. If the prefetch already finished, the toggle applies the data instantly — no waiting.

Only `EssaySubmission.tsx` needs to change. No backend, contract, or query-options changes required.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Implement](./phase-01-implement.md) | Completed |
| 2 | [Verify](./phase-02-verify.md) | Completed |

## Acceptance Criteria

- [x] On mount (and on question change), `prefetchQuery` fires for valid questions — no UI effect, no loading indicator
- [x] Toggle ON with cached data: instant fill, no `isFetchingSample` spinner
- [x] Toggle ON without cached data (prefetch still in-flight or failed): existing `fetchQuery` path runs, loading spinner shows as before
- [x] No prefetch for custom questions, fallback questions, revision mode, or full-test retry
- [x] `staleTime: Infinity` on `sampleEssayQueryOptions` ensures cache never goes stale — prefetch fires once per question per session

## Completion Notes

- Implemented in `apps/web/src/app/components/EssaySubmission.tsx`.
- Verified with `pnpm run typecheck`, `pnpm run check`, `git diff --check`, tester pass, debugger audit, and code-reviewer pass.
- Browser smoke against `/submit/custom` reached the local app but redirected to sign-in before the submission UI mounted; no credentials entered and no auth bypass attempted.
- Residual gap: no automated component/UI test exists for this toggle path yet.

## Dependencies

- Builds on completed plan `260628-1545-sample-essay-mode-switch`
