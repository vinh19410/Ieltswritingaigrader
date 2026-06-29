## Executive Summary

No prefetch-specific regression found in the audited paths.

Evidence says:
- mount prefetch and toggle fetch share one in-flight TanStack Query promise for the same key, so no duplicate sample request race
- question-change invalidation via `sampleRequestId` still suppresses stale async writes from old questions
- prefetch is gated off for custom, revision, full-test session, and full-test retry paths
- cache-first toggle keeps the old fallback/restore/disabled behavior when cache is absent or prefetch fails

Unrelated uncommitted layout edits exist in `apps/web/src/app/components/EssaySubmission.tsx`. Not part of this audit. No uncommitted diff in `_fullscreen/submit.$questionId.tsx`.

## Evidence + Hypotheses

### H1. Mount prefetch + toggle can fork into duplicate requests or stale sample writes

Tested against:
- `apps/web/src/app/components/EssaySubmission.tsx:114-117`
- `apps/web/src/app/components/EssaySubmission.tsx:159-187`
- `node_modules/.pnpm/@tanstack+react-query@5.100.14_react@18.3.1/node_modules/@tanstack/query-core/src/queryClient.ts:370-378`
- `node_modules/.pnpm/@tanstack+react-query@5.100.14_react@18.3.1/node_modules/@tanstack/query-core/src/query.ts:405-418`

Result:
- `prefetchQuery` is implemented as `fetchQuery(...).then(noop).catch(noop)`.
- `query.fetch()` returns the existing `retryer.promise` while `fetchStatus !== 'idle'`.
- So when prefetch is already running, toggle-time `fetchQuery(sampleEssayOptions)` joins the same in-flight promise. No second network request.
- If question changes mid-flight, `selectedQuestion?.id` effect increments `sampleRequestId` and resets local sample state at `EssaySubmission.tsx:91-102`; the old async resolution is ignored by the `sampleRequestId.current !== requestId` guards at `174-177` and `185-186`.

Conclusion: eliminated.

### H2. New prefetch effect can leak into unsupported paths

Tested against:
- `apps/web/src/app/components/EssaySubmission.tsx:59-60`
- `apps/web/src/app/components/EssaySubmission.tsx:111-117`
- `apps/web/src/routes/_fullscreen/submit.$questionId.tsx:123-155`
- `apps/web/src/routes/_fullscreen/submit.$questionId.tsx:158-195`
- `apps/web/src/app/components/full-test-session.tsx:159-170`

Result:
- Custom submit path passes `selectedQuestion={null}`. `showSampleSwitch` is false, so prefetch effect does not run.
- Revision path passes `isRevision={revise}`. `showSampleSwitch = enableSampleMode && !isRevision && canFetchSampleEssay(...)`, so revision disables both switch and prefetch.
- Full-test retry path passes `enableSampleMode={fullTestTask2Retry !== true}`. When retry is active, switch/prefetch are disabled.
- Full-test session always passes `enableSampleMode={false}`.
- Fallback ids are explicitly excluded by `canFetchSampleEssay()` via `!id.startsWith("fallback-")`.

Conclusion: eliminated.

### H3. Cache-first toggle changes old fallback, snapshot restore, disabled state, or public contract

Tested against:
- pre-change toggle flow from `HEAD` in `EssaySubmission.tsx`
- current `apps/web/src/app/components/EssaySubmission.tsx:146-189`
- `apps/web/src/app/components/EssaySubmission.tsx:268-281`
- `apps/web/src/app/server-state-query-options.ts:42-49`

Result:
- Snapshot restore still happens because `userSectionsSnapshot.current = cloneSections(sections)` is still set before sample application; toggle-off still restores snapshot at `149-155`.
- On cache miss, behavior is unchanged: set `isFetchingSample`, await `fetchQuery`, restore on error, toast on error, clear loading in `finally`.
- On prefetch failure, mount prefetch swallows the error (`prefetchQuery(...).catch(noop)`), but later toggle still sees no cached data and executes the same old `fetchQuery` + error fallback path.
- Disabled state is unchanged for uncached/in-flight fetches: switch disabled while `isFetchingSample`, submit button disabled while `isSampleMode`.
- Query option contract is unchanged: same `sampleEssayQueryOptions(questionId)` key/function/retry/staleTime in `server-state-query-options.ts`.

Conclusion: eliminated.

## Timeline

### Normal real-question mount
1. `showSampleSwitch` becomes true.
2. Effect runs `prefetchQuery(sampleEssayQueryOptions(questionId))`.
3. No UI state changes on mount.

### User toggles sample while prefetch still running
1. Toggle sets snapshot, `isSampleMode=true`.
2. `getQueryData` misses.
3. `fetchQuery` joins the existing prefetch promise for the same query key.
4. Spinner shows via `isFetchingSample=true`.
5. Resolve fills sample; reject restores draft and toasts.

### User changes question during in-flight sample fetch
1. `[selectedQuestion?.id]` effect resets local question/sample state and increments `sampleRequestId`.
2. Old promise settles later.
3. Old handler exits via request-id guard, so no stale section overwrite.

## Residual Risk

One narrow UI timing edge remains theoretical: `selectedQuestion` is prop-driven, while `taskType/sections` reset in an effect, so there is already a brief post-navigation render before local state catches up. The prefetch patch does not create that pattern; it already existed in the component.

## Unresolved Questions

None.
