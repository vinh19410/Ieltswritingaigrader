---
title: Sample Essay Prefetch
created: 2026-06-29
type: technical-journal
---

# Sample Essay Prefetch

## Context

Sample essay mode already fetched model answers lazily. The UX issue: after opening a real question, toggling model-answer mode could still wait on the first fetch even though the question was known at mount.

## What Happened

- Added a guarded background `prefetchQuery` in `EssaySubmission` for eligible real questions.
- Added a cache-first branch in `handleSampleToggle` so warm sample data fills immediately without setting `isFetchingSample`.
- Kept the cold-cache path on `fetchQuery`, including spinner, request-id guard, draft restore, and error toast.
- Preserved gating for custom questions, fallback questions, revision mode, Full Test session, and Full Test Task 2 retry.
- Updated changelog, codebase summary, system architecture, and plan status.

## Decisions

- Used the existing `sampleEssayQueryOptions` rather than adding a separate prefetch helper.
- Kept `staleTime: Infinity` behavior unchanged because sample essays are session-stable.
- Did not modularize `EssaySubmission.tsx`; the plan was intentionally one-file and a split would be unrelated cleanup.

## Verification

- `pnpm run typecheck`
- `pnpm run check`
- `git diff --check`
- Tester, debugger, and code-reviewer subagent passes.
- Docs validation via docs-manager.

## Next

- Add component-level coverage for warm-cache and cold-cache sample toggle behavior when frontend test infra is available.
