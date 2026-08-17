# Tester: issue #222 learning content → DeepSeek V4 Flash

Date: 2026-08-17  
Worktree: `Ieltswritingaigrader-222-learning-content-deepseek-v4-flash`  
Branch: `feat/222-learning-content-deepseek-v4-flash`  
Plan: `plans/260817-2058-learning-content-deepseek-v4-flash/`  
Mode: Diff-aware + **đúng 3 lệnh user giao**. Không sửa implementation. Không invent mock.

## Diff-aware mode: analyzed 20 changed files

Working tree (unstaged + untracked) vs `HEAD`:

**Changed (impl/tests):**
- `apps/api/src/writing-questions/learning-content-openai-runtime.ts` + `.test.ts` (new)
- `apps/api/src/writing-questions/learning-content-completion-params.ts` + `.test.ts` (new)
- `apps/api/src/writing-questions/writing-guide.service.ts` + `.test.ts`
- `apps/api/src/writing-questions/collocation.service.ts` + `.test.ts`
- `apps/api/src/writing-questions/sample-essay-framework.service.ts` + `.test.ts`
- `apps/api/src/ai-usage-log/model-pricing.ts` + `.test.ts` (new)
- `apps/api/.env.example`

**Changed (docs/plans, no tests):** `docs/deployment-guide.md`, `docs/docker-hub-vps-deploy-runbook.md`, `docs/system-architecture.md`, 4 file plan `260817-2058-*`.

**Mapped (Strategy A) — lý do chọn:**

| Changed | Mapped test | Why |
|---------|-------------|-----|
| `learning-content-openai-runtime.ts` | `learning-content-openai-runtime.test.ts` | A — default Flash, official key gate |
| `learning-content-completion-params.ts` | `learning-content-completion-params.test.ts` | A — official flatten vs custom image_url |
| `writing-guide.service.ts` | `writing-guide.service.test.ts` | A — official host flatten + custom image_url |
| `collocation.service.ts` | `collocation.service.test.ts` | A — empty retry 1 lần |
| `sample-essay-framework.service.ts` | `sample-essay-framework.service.test.ts` | A — official Flash + custom image_url |
| `model-pricing.ts` | `model-pricing.test.ts` | A — Flash cost ≠ 0 |

User lệnh chạy **toàn bộ** `src/writing-questions/*.test.ts` + pricing → regression prewarm/prompt/sample-essay luôn. Không escalate `--full` monorepo: `package.json` / `tsconfig` / grading / contracts không đổi.

**Unmapped:**
- [!] `apps/api/.env.example` — không test (operator env). Static: `LEARNING_CONTENT_MODEL=deepseek-v4-flash`; `OPENAI_MODEL=gpt-5.6-luna` không flip.
- Docs/plans: không cần test.

```
Diff-aware mode: analyzed 20 changed files
  Changed: 3 learning services + 2 helpers + pricing + env/docs/plans
  Mapped: 6 test files (Strategy A) + 8 sibling writing-questions tests (user lệnh)
  Unmapped: .env.example, docs, plans
Ran 170/170 tests (diff-based + user glob): 170 passed, 0 failed
```

## Test Results Overview

| Command | CWD | Exit | Result |
|---------|-----|------|--------|
| `pnpm --filter @writebuddy/contracts build` | worktree root | **0** | `tsc -p tsconfig.json` |
| `pnpm --filter @writebuddy/api typecheck` | worktree root | **0** | `tsc --noEmit` |
| `node --import tsx --test src/writing-questions/*.test.ts src/ai-usage-log/model-pricing.test.ts` | `apps/api` | **0** | 170 pass / 0 fail |

- **Total**: 170 tests / 22 suites
- **Passed**: 170 | **Failed**: 0 | **Skipped**: 0 | **todo**: 0 | **cancelled**: 0
- **Duration**: 3057ms (1 run). Coverage subset 78 tests: 3043ms. Không flake trên 2 run.
- **Slow**: `WritingGuideService` 2033ms (nhiều case regen ~240–680ms). Không fail.

Không skip/todo. Log stderr `serving stale cache` / `collocation provider down` / prewarm `503 gpt-5.6-luna` = fixture cũ, không phải fail.

## AC verification

| AC | Verdict | Evidence |
|----|---------|----------|
| 3 surface default `deepseek-v4-flash` | **PASS** | `LEARNING_CONTENT_DEFAULT_MODEL` + 3 constructor `resolveLearningContentRuntime`. Test runtime unset → Flash. Essay official `request.model === 'deepseek-v4-flash'`. |
| Official host: no `image_url`, string content, `max_tokens`, thinking disabled, dedicated key | **PASS** | Adapter test + guide flatten + essay official. Runtime throw nếu official + chỉ `OPENAI_API_KEY`. Không `extra_body`. |
| Custom host: giữ `image_url`, chỉ `max_completion_tokens` | **PASS** | Adapter custom + empty baseURL. Guide gửi `image_url` khi default/custom. Essay prewarm Task 1 giữ `image_url`. Không `thinking`. |
| Collocation empty retry 1 lần | **PASS** | `retries once when the first content is empty then throws if still empty` — 2 create, retry message `Return the JSON object now.`. Valid JSON = 1 call. Code: `!text?.trim()`. |
| Pricing Flash ≠ 0 | **PASS** | `computeCost('deepseek-v4-flash', 1e6, 1e6) === 0.88` (0.22+0.66). Unknown model vẫn 0. Luna không đụng. |
| Grading files không đổi | **PASS** | `git status` rỗng `apps/api/src/grading`, `grading-evals`, `packages/contracts`. Essay vẫn `createGradingOpenAiClient`. `OPENAI_MODEL` grading/rewrite/onboarding/extract không sửa. |

Version stamp không bump: `GUIDE_SCHEMA_VERSION='2026-08-16-v1'`, `COLLOCATION_PROMPT_VERSION='2026-08-15-v1'`, `IELTS_WRITING_FRAMEWORK_VERSION='2026-08-16-v1'`.

## Coverage Metrics

Node `--experimental-test-coverage` trên 6 file impl (78 test):

| File | Lines | Branches | Funcs | Status |
|------|------:|---------:|------:|--------|
| `learning-content-openai-runtime.ts` | 100% | 96.88% | 100% | PASS |
| `learning-content-completion-params.ts` | 100% | 90.63% | 100% | PASS |
| `model-pricing.ts` | 94.44% | 92.86% | 88.89% | PASS (L18 `}` only) |
| `collocation.service.ts` | 96.68% | 78.23% | 90.91% | PASS line / branch ok (≥70%) |
| `writing-guide.service.ts` | 97.97% | 74.77% | 92.86% | PASS |
| `sample-essay-framework.service.ts` | 94.79% | 71.88% | 82.86% | PASS |
| **all included** | **96.80%** | **78.23%** | **90.63%** | line/func ≥80%; branch ≥70% |

Branch <80% chủ yếu path cũ (force in-flight, generateOnDemand) — không phải adapter mới.

## Failed Tests

Không.

## Public contracts

**Intact.** `packages/contracts` 0 diff. Rebuild contracts xanh. Không export `LEARNING_CONTENT_*`. `GUIDE_SCHEMA_VERSION` không đổi. Typecheck API phụ thuộc contracts dist — pass.

## Build Status

- **Contracts build**: PASS
- **API typecheck**: PASS
- **Warnings**: none từ tsc
- **Dependencies**: resolved (tsx/node test chạy thẳng)
- **Production build API/web**: không chạy (ngoài lệnh)

## Critical Issues

Không blocking.

## Test gaps (không fail AC)

1. **CollocationService** `makeService` hardcode `testConfig()` — không có case official host. Adapter + guide/essay cover shape; wiring colloc `baseURL` chỉ static-review (`collocation.service.ts:230-235`).
2. Retry colloc: có empty→empty throw; **không** empty→JSON success. Whitespace-empty dựa `trim()`, không case riêng.
3. Guide official test không assert `model === 'deepseek-v4-flash'` (essay có).
4. Flatten branch `content` non-array / `image_url` thiếu url chưa test (line 100%, branch 90.63%).

## Recommendations

1. P2 — `makeService` colloc nhận `env`; 1 test official host (no `image_url` / `max_tokens` / thinking disabled).
2. P3 — 1 test empty rồi JSON hợp lệ → 2 create, persist groups.
3. P3 — Guide official assert `request.model`.

## Performance Metrics

- Focused suite: **3.06s** / 170 tests
- Chậm nhất: `WritingGuideService` ~2.0s (pre-existing regen waits)
- Không memory leak tín hiệu

## Next Steps

1. Lead: AC xanh — có thể review/ship
2. Optional: 2–3 test gap trên nếu muốn khóa wiring colloc official
3. Không cần full suite trừ khi merge đụng shared config

## Unresolved Questions

- Không chạy live `/v1/models` / smoke official DeepSeek (plan unverified #1). Operator gate ngoài scope tester.
- Wokushop list `deepseek-v4-flash`? Plan open question — không block test.
