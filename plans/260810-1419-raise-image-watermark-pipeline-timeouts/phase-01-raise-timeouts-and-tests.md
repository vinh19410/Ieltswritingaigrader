---
phase: 1
title: "Raise timeouts + unit tests"
status: pending
priority: P1
effort: "30m"
dependencies: []
---

# Phase 1: Raise timeouts + unit tests

## Overview

Permanently raise download and magick timeouts in the shared image pipeline, with a small regression test so values cannot silently drop back.

## Requirements

- Functional: large downloads/magick runs get up to 60s each before abort
- Non-functional: public pipeline API surface unchanged; fail-soft `null` behavior preserved
- TDD: add/adjust tests that lock the new timeout constants before/with the constant change

## Architecture

Single module constants → used by:

- `downloadImage` → `AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS)`
- `removeWatermark` → `execFileAsync(..., { timeout: MAGICK_TIMEOUT_MS })`

No Nest/DI change. Live crawler and batch script pick up new values automatically.

## Related Code Files

- Modify: `apps/api/src/writing-question-crawler/image-watermark-pipeline.ts`
- Modify: `apps/api/src/writing-question-crawler/image-watermark-pipeline.test.ts`

## Implementation Steps (TDD)

1. **Test first:** export timeout constants (or a read-only `getImagePipelineTimeouts()`) and assert:
   - `DOWNLOAD_TIMEOUT_MS === 60_000`
   - `MAGICK_TIMEOUT_MS === 60_000`
2. Optionally assert that download passes `AbortSignal` / magick passes `timeout` option with those values if easy without brittle mocks.
3. Raise constants in `image-watermark-pipeline.ts`:
   - `DOWNLOAD_TIMEOUT_MS = 60_000`
   - `MAGICK_TIMEOUT_MS = 60_000`
4. Run: `pnpm --filter @writebuddy/api exec node --import tsx --test src/writing-question-crawler/image-watermark-pipeline.test.ts` (or project-equivalent).
5. Confirm existing happy-path / fail-soft tests still pass.

## Success Criteria

- [ ] Constants are 60s / 60s
- [ ] Regression test asserts both values
- [ ] Full pipeline unit file passes
- [ ] No unrelated files changed

## Risk Assessment

- Exporting constants is a tiny public surface expansion within the module; acceptable for testability (red-team #3).
