---
phase: 2
title: "Integrate logging into grading service"
status: done
priority: P1
effort: "1h"
dependencies: [1]
---

# Phase 2: Integrate logging into grading service

## Overview

Wire `AiUsageLogService` into `GradingService` to log token usage and latency after each grading OpenAI call.

## Requirements

- Functional: Every grading AI call (success AND failure) logs usage with type `"grading"`, referenceId = essayId
- Functional: Failed calls log with `success: false`, `error: <message>`, tokens = 0
- Non-functional: Latency measured from before `openai.chat.completions.create` to after response/error received

## Related Code Files

- Modify: `apps/api/src/grading/grading.module.ts` — import `AiUsageLogModule`
- Modify: `apps/api/src/grading/grading.service.ts` — inject `AiUsageLogService`, capture `response.usage`, measure latency, call `logUsage()`

## Implementation Steps

1. In `grading.module.ts`: add `AiUsageLogModule` to imports array

2. In `grading.service.ts`:
   - Inject `AiUsageLogService` in constructor
   - Record `startTime = Date.now()` before the OpenAI call
   - On success: compute `latencyMs`, extract `response.usage` tokens, call `logUsage({ ..., success: true })`
   - On failure (catch block): compute `latencyMs`, call `logUsage({ ..., success: false, error: err.message, promptTokens: 0, completionTokens: 0, totalTokens: 0 })`
   - Re-throw the error after logging (existing error handling unchanged)

## Success Criteria

- [ ] Grading endpoint logs usage to `ai_usage_logs` on both success and failure
- [ ] Successful calls include accurate token counts from response.usage
- [ ] Failed calls log with `success: false`, error message, tokens = 0
- [ ] Latency accurately reflects OpenAI round-trip time
- [ ] Existing grading behavior unchanged (errors still thrown to client)
- [ ] Typecheck passes

## Risk Assessment

- OpenAI SDK v5 `response.usage` may be null if API errors — guard with optional chaining
