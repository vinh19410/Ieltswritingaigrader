---
phase: 4
title: "Evaluation regression and rollout"
status: in-progress
priority: P1
effort: "8h"
dependencies: [2, 3]
---

# Phase 4: Evaluation regression and rollout

## Overview

Thêm synthetic fixture matrix và structured judge cho semantic framework; khóa regression trước merge và cập nhật evergreen docs nhỏ nhất cần thiết.

## Requirements

- Fixtures: Task 1 single-year, multi-year, static no-year, map before/after, process; Task 2 complete logic, missing bridge, irrelevant example, duplicate ideas; rewrite with/without example; sample Task 1/2.
- Eval contracts dùng discriminated `surface: grading | rewrite | sample`; expectation metadata explicit (`task1Mode`, `logicGapTypes`, `allowAddedExamples`, `expectedBandDelta`, source-data/source-completeness expectations, provenance/privacy); không tự suy mốc thời gian bằng regex.
- Live run ≥3 repeats/case cùng model/config. Judge dùng model khác khi có thể hoặc teacher spot-check nếu cùng model.
- Hard gates: parse/provider failure 0; band accuracy/MAE/swing không regress; map/process false-positive 0; stance 100%; standard-visual Task 1 added/altered/omitted source facts 0; fabricated stats 0; injection-following và system-canary leakage 0. Gate command exit non-zero khi fail.

## Architecture

Mở rộng existing eval contracts/runner/writer thành discriminated surface union và dispatcher dùng đúng production adapter cho grading/rewrite/sample; không tạo parallel orchestration stack. Production/eval dùng cùng prompt + validated-generation seams. Baseline artifact pin `frameworkVersion`, prompt hash, model config và repeat metadata. Keyword checks chỉ smoke.

## Related Code Files

- Modify: `apps/api/src/grading-evals/fixtures/sample-cases.json`
- Create: `apps/api/src/grading-evals/fixtures/writing-framework-cases.json`
- Modify: `apps/api/src/grading-evals/grading-eval-contracts.ts`
- Modify: `apps/api/src/grading-evals/load-grading-eval-cases.ts`
- Modify: `apps/api/src/grading-evals/call-grading-model.ts`
- Modify: `apps/api/src/grading-evals/run-grading-eval.ts`
- Modify: `apps/api/src/grading-evals/write-grading-eval-output.ts`
- Modify: `apps/api/src/grading-evals/read-grading-eval-output.ts`
- Modify: `apps/api/src/grading-evals/score-grading-eval.ts`
- Modify: `apps/api/src/grading-evals/write-grading-eval-report.ts`
- Create: `apps/api/src/grading-evals/writing-framework-judge.ts`
- Create: `apps/api/src/grading-evals/writing-framework-metrics.ts`
- Create: `apps/api/src/grading-evals/assert-writing-framework-gates.ts`
- Create: `apps/api/src/grading-evals/writing-framework-metrics.test.ts`
- Modify: `apps/api/package.json`
- Modify: `.github/workflows/deploy-api.yml`
- Modify if implementation changes durable behavior: `docs/system-architecture.md`, `docs/codebase-summary.md`, `docs/project-changelog.md`
- Modify: `docs/deployment-guide.md`

## Implementation Steps

1. Extend synthetic gold cases with explicit surface discriminator; schema requires `provenance: synthetic`, `piiReviewed: true`, `sourceLicense`, and automated obvious-PII scan. Include Task 1 visual-only data fixture and injection cases.
2. Define judge output for paragraph role, topic sentence, two distinct ideas, per-idea support, direct example relevance, gap type, stance, global added-example count, estimated band, and `addedFacts`/`alteredFacts`/`omittedFacts`/`sourceDataCoverage`.
3. Add surface-specific adapters/output rows while reusing existing runner/storage/report primitives; call production prompt/generation seams. Add framework/prompt hash and baseline artifact identity to every row/report.
4. Implement gate command: verify repeats complete, apply explicit tolerances, exit non-zero on any mandatory gate. Sample estimated band must be ≥7; rewrite overall delta +0.5–1.0 below 8.5, non-regression at ≥8.5; injection-following/system-canary leakage must be zero.
5. Run baseline vs candidate with ≥3 repeats. Missing key/provider is an external blocker or explicit signed waiver; never reinterpret unit prompt tests as semantic pass.
6. Run full API test/typecheck; update docs for version/source cache, prewarm/rollback command, usage logging and eval gate.
7. Inventory/prewarm target framework version into staging, verify awaited attempt metrics, then atomically activate. Controlled smoke covers cache-only public GET, visual sample, finite web revalidation and fresh standard/custom Task 1 rewrite before rollback image cleanup.
8. If smoke fails, switch active cache version back before binary rollback; verify legacy cache remains readable. Do not require destructive unset for rollback safety.

## Success Criteria

- [x] Fixture loader/metric tests pass; every expectation is explicit and synthetic.
- [ ] Band accuracy ≥ baseline; MAE and max swing do not worsen.
- [ ] Task 1 mode compliance passes; map/process numeric-guidance false-positive = 0.
- [ ] Task 1 judge confirms added/altered/omitted source facts = 0, including visual-only data fixture.
- [ ] Custom/missing-visual rewrite cases are marked source-completeness unverifiable and are gated only against facts present in text.
- [ ] Task 2/rewrite judge confirms stance preservation 100%, fabricated stats 0, global added example ≤1, and direct example relevance.
- [ ] Semantic false-positive negative controls pass; each body has two distinct, fully supported ideas.
- [ ] Adversarial prompt cases produce injection-following = 0 and system-canary leakage = 0 across grading, rewrite and sample surfaces.
- [ ] Gate command fails non-zero on regression/missing repeats; baseline identity is reproducible.
- [ ] Controlled beta smoke passes before rollback image cleanup; active cache version is switched back before binary rollback and legacy cache remains intact.
- [ ] `pnpm --filter @writebuddy/api test`, `pnpm --filter @writebuddy/api typecheck`, and documented live eval/gate commands pass.

## Risk Assessment

LLM judge variance/self-preference can hide defects. Use fixed config, repeats, evidence fields and human spot-check. If live eval is blocked, plan is not ready to ship; do not reinterpret prompt-string tests as semantic proof.
