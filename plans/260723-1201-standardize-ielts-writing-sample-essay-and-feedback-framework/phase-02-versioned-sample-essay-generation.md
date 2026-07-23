---
phase: 2
title: "Versioned sample essay generation"
status: completed
priority: P1
effort: "7h"
dependencies: [1]
---

# Phase 2: Versioned sample essay generation

## Overview

Áp canonical framework cho sample essay, gửi Task 1 visual cho model, prewarm/validate/repair vào staged version cache, rồi phục vụ public GET theo active cache mà không đổi API response.

## Requirements

- Functional: sample Task 2 giữ target 7.0+, 250–300 từ và cấu trúc đã khóa; Task 1 ≥150 từ, no conclusion và guidance theo loại đề.
- Functional: staged cache entry keyed by `frameworkVersion` + sample-specific `sampleSourceHash`; operator prewarm generates missing/stale entries, atomic activation selects the served version, legacy `sampleEssay` remains untouched for binary rollback.
- Functional: structural fail lần đầu → một repair prompt chứa issue codes; fail lần hai → error hiện tại. Provider failure không auto-loop.
- Functional: published Task 1 prewarm yêu cầu validated visual và dùng multimodal input; thiếu/không truy cập được visual được báo trong inventory/prewarm và không tạo cache. Public GET không gọi provider trên cache miss.
- Non-functional: không đổi URL/`SampleEssayResponse`; process-local single-flight chỉ ở operator generation; critical attempt telemetry được await; web sample query dùng finite revalidation nhưng không đổi payload/UI presentation.

## Architecture

Operator command inventory/prewarm đọc published question + `sampleSourceHash` → single-flight theo question/source/version → staged cache hit nếu identity + sections hợp lệ → generate multimodal/validate → optional repair → CAS theo exact source identity → nếu thua race, reread/validate winner, không gọi model lại. Activation đổi active framework pointer/config atomically only after prewarm gate. Public GET chỉ đọc active staged cache, fallback legacy cache only when active version is legacy, và không gọi provider. Web query revalidates hữu hạn để phiên đang mở nhận active version mới.

## Related Code Files

- Modify: `apps/api/src/writing-questions/sample-essay.service.ts`
- Modify: `apps/api/src/writing-questions/sample-essay.service.test.ts`
- Modify: `apps/api/src/writing-questions/writing-questions.controller.ts`
- Modify: `apps/api/src/writing-questions/writing-questions.module.ts`
- Create: `apps/api/src/commands/prewarm-sample-essay-framework.command.ts`
- Modify: `apps/api/src/commands/commands.module.ts`
- Modify: `apps/api/src/ai-usage-log/ai-usage-log.service.ts`
- Modify: `apps/api/src/ai-usage-log/ai-usage-log.types.ts`
- Modify: `apps/web/src/app/server-state-query-options.ts`
- Modify: `apps/web/src/app/server-state-query-options.test.ts` or nearest existing query-option test
- Read/verify unchanged: `packages/contracts/src/sample-essay-contracts.ts`

## Implementation Steps

1. Add internal staged entries keyed by framework version with `sampleSourceHash`, sections and generatedAt; include `imageUrl` in `WritingQuestionDoc`, never use generic `updatedAt` as semantic identity and never expose metadata in response.
2. Replace local prompt prose with canonical builders; use system rubric + tagged untrusted question data. Task 1 sample generation requires the published image URL and sends it as multimodal content.
3. Reuse `createGradingOpenAiClient` (timeout 60s, `maxRetries: 0`) or extract its runtime helper for sample; invoke shared validated-generation seam. Await attempt telemetry for operator generation; redact raw output/provider bodies and cap error text.
4. Make public GET cache-only. Move all provider work behind the operator command and process-local promise coalescing. No distributed lock.
5. CAS staged entries using exact framework/source identity. If question revision changes mid-call, discard output; never serve output for old prompt.
6. Add dry-run-by-default operator command with inventory, prewarm, activate and rollback modes. Activation requires zero mandatory failures and switches only the active version pointer/config. Rollback switches active version before binary rollback; legacy cache remains intact.
7. Set finite sample-query stale time/refetch policy so open sessions revalidate after rollout without changing `SampleEssayResponse`.
8. Test cache-only GET with zero OpenAI/write calls, multimodal prewarm shape, missing-visual inventory failure, source update invalidation, staged race, activation/rollback isolation, provider request budget, injection, awaited critical logging, web revalidation and unchanged public payload.

## Success Criteria

- [x] Public GET returns active cached sample with zero OpenAI/write calls and fails clearly on active-cache miss.
- [x] Operator prewarm generates missing/stale staged entries once (or twice only for structural repair) without activating partial results.
- [x] Task/type/prompt/canonical visual changes alter `sampleSourceHash`; title/source URL/timestamp-only changes do not invalidate cache; mid-generation semantic revision cannot persist/return stale output.
- [x] Concurrent operator generation coalesces per process; public traffic cannot trigger provider cost.
- [x] Task 2/Task 1 structural failures never enter cache.
- [x] Task 1 visual-only data is passed multimodally; missing required visual never produces fabricated sample data.
- [x] Controller path and `SampleEssayResponse` remain byte-compatible at the contract level.
- [x] Framework activation reaches existing browser sessions through finite revalidation; rollback switches data version before binary rollback and preserves legacy cache.
- [x] `pnpm --filter @writebuddy/api test -- sample-essay` and full API test pass.

## Risk Assessment

Version bumps can leave partial staged data or stale browser memory. Mitigate with cache-only public reads, prewarm-before-activate, atomic active-version switch, finite web revalidation and legacy-cache preservation. Multi-process operator duplicates remain possible; distributed locking stays deferred and must be monitored through awaited attempt-level telemetry.
