---
title: "Learning content DeepSeek V4 Flash"
description: "Tách 3 surface học (guide, collocations, bài mẫu) sang deepseek-v4-flash; grading giữ OPENAI_MODEL."
status: completed
priority: P1
effort: 1d
issue: 222
branch: develop
tags: [backend, api, feature, writing-questions]
blockedBy: []
blocks: []
created: 2026-08-17
---

# Learning content DeepSeek V4 Flash

## Overview

Đổi **chỉ** 3 surface học — writing guide, collocations, sample essay — sang model official `deepseek-v4-flash`. Grading / rewrite / onboarding / file-extract **không** đổi. Không flip `OPENAI_MODEL`.

Hiện 3 service đọc `OPENAI_MODEL` (prod `.env.example` = `gpt-5.6-luna`). Prewarm 2026-08-16 503 vì channel luna chết. User muốn 3 surface này dùng DeepSeek V4 Flash.

## Scope Challenge

HOLD SCOPE. Không `--yagni`. Kongming `--advice` **fail 402** (balance exhausted) — design lock bởi main agent từ 2 researcher + 1 scout.

- Existing: `WritingGuideService`, `CollocationService`, `SampleEssayFrameworkService` đều `config.get('OPENAI_MODEL', 'gpt-4o-mini')`. Public GET lazy, admin POST generate, CLI prewarm inherit `this.model`.
- Requested: 3 surface dùng DeepSeek V4 Flash. Deliver đủ, kể cả Task 1.
- Complexity: ~8 file modify + 2 file mới + tests. 0 Nest module mới. 3 phase.

## Advice supervision

| Checkpoint | Result |
|---|---|
| After research | Kongming spawn 402 Payment Required. Không retry cùng lỗi. |
| Design lock | Main agent. Approach **D** (host-aware adapter) + user scope: **cả 3** surface Flash. Không hybrid Task 1 essay ở lại luna. |

## Locked decisions

| # | Decision | Do not |
|---|---|---|
| 1 | Env `LEARNING_CONTENT_MODEL` default code `deepseek-v4-flash`. Optional `LEARNING_CONTENT_BASE_URL` / `LEARNING_CONTENT_API_KEY` fallback `OPENAI_*`. | Flip `OPENAI_MODEL`. Fallback model về `OPENAI_MODEL`. |
| 2 | Official model id **`deepseek-v4-flash`** only. | Slug `DeepSeek-V4-Flash`, `deepseek-v4-flash-0731`, `deepseek-chat`. |
| 3 | Host-aware adapter. Host `api.deepseek.com`: `thinking: { type: 'disabled' }` top-level, **chỉ** `max_tokens`, flatten user content **string-only**. Custom gateway: isolate model; **chỉ** `max_completion_tokens` (contract reasoning/luna hiện tại); giữ `image_url` Task 1; **không** gửi `thinking` trừ khi host official. Official DeepSeek host mà thiếu `LEARNING_CONTENT_API_KEY` → throw, không gửi `OPENAI_API_KEY` sang DeepSeek. | Một contract cho mọi host. Dual token fields trên custom (gãy rollback luna). Swap global `OPENAI_BASE_URL`. Python `extra_body` trên Node. |
| 4 | Cả 3 surface Flash, kể cả Task 1 essay. Official DeepSeek = text-only chart (prompt + type + URL). | Cắt Task 1 về luna (đó là scope cut). Gửi `image_url` lên official DeepSeek. |
| 5 | Không bump `GUIDE_SCHEMA_VERSION` / `COLLOCATION_PROMPT_VERSION` / `IELTS_WRITING_FRAMEWORK_VERSION`. Cache luna serve đến force/prewarm. | Nhét model vào version stamp. Big-bang invalidate. |
| 6 | Collocation: 1 retry khi `content` rỗng (JSON-mode bug official). Guide/essay đã có 1 repair. | Rewrite collocation thành full `runValidatedWritingGeneration` trừ khi retry không đủ. |
| 7 | Prewarm/admin/public **không** sửa call graph. Inherit `this.model`. | Endpoint mới. Model override trong `WritingSurfaceGenerationOptions`. |
| 8 | Sample essay **giữ** `createGradingOpenAiClient` (120s). Chỉ đổi input model/key/url. | Đổi timeout grading factory. |
| 9 | 3 constructor xóa early `OPENAI_API_KEY` throw. Helper là cổng key learning. Store `this.runtime`. Helper unit-testable khi chỉ có `LEARNING_CONTENT_API_KEY`. Nest process **vẫn** require `OPENAI_API_KEY` (grading/rewrite/extract/onboarding). | Giữ throw cũ ở 3 learning constructor (chặn dedicated override). Đừng claim “API boot không cần OPENAI_API_KEY”. |
| 10 | Official Node: `thinking` **top-level** trên `create()`. | Python `extra_body` trên Node client. |

## Research

| Report | Verdict |
|---|---|
| [researcher-01](./reports/researcher-01-deepseek-v4-flash-api.md) | Official: JSON OK; thinking default on; `max_tokens`; user content string; vision **không**. |
| [researcher-02](./reports/researcher-02-learning-content-model-routing.md) | Isolation = 1 helper + env mới. Cache không chứa model. |
| Scout (session) | Trigger: public GET, admin POST generate-*, CLI prewarm. Chỉ grading có `OPENAI_MODEL_TASK1`. |

Official: https://api-docs.deepseek.com/ · JSON https://api-docs.deepseek.com/guides/json_mode · Thinking https://api-docs.deepseek.com/guides/thinking_mode · Chat Completions https://api-docs.deepseek.com/api/create-chat-completion · Pricing https://api-docs.deepseek.com/quick_start/pricing/

## Cross-Plan Dependencies

| Rel | Plan | Note |
|---|---|---|
| Context | `2026-08-16-prewarm-learning-content` (completed) | Prewarm inherit model. Không block. |
| Context | `260814-sample-essay-guide-anchored-lazy-generation` (completed) | Essay neo G+C. Không bump version → hash không đổi. |
| Context | `260817-1846` / issue #220 | Admin regen G→C→E inherit service model. |
| Stale | `260608-1648-preseed-writing-guides` (pending) | Superseded by prewarm. Không `blocks`. |

`blockedBy` / `blocks`: rỗng.

## Phases

| Phase | Name | Status |
|---|---|---|
| 1 | [Runtime helper + wire 3 services](./phase-01-start.md) | Completed |
| 2 | [Completion adapter + collocation retry](./phase-02-completion-adapter-and-collocation-retry.md) | Completed |
| 3 | [Docs, pricing, operator smoke](./phase-03-docs-operator-smoke-and-pricing.md) | Completed |

1 → 2 → 3 sequential. Phase 3 docs có thể soạn song song sau phase 1 env names ổn.

## Success Criteria

- [x] 3 surface gọi `deepseek-v4-flash` khi `LEARNING_CONTENT_MODEL` unset hoặc set Flash
- [x] `OPENAI_MODEL` / `OPENAI_MODEL_TASK1` không đổi hành vi grading/rewrite/onboarding/extract
- [x] Official DeepSeek host: không `image_url`, có `max_tokens`, thinking disabled
- [x] Custom gateway: Task 1 vẫn gửi `image_url`; model vẫn Flash
- [x] Cache luna còn `current` thì public GET **không** regen
- [x] Admin `?force=true` / prewarm miss → model mới
- [x] Collocation empty `content` retry 1 lần rồi mới throw
- [x] `pnpm --filter @writebuddy/api typecheck` + tests writing-questions / runtime helper xanh

## Non-goals

Grading, rewrite, file-extract, onboarding, watermark. Bump 3 version constants. Job/cron prewarm prod. UI đổi model. Đổi prompt schema. Mega-regen fleet khi deploy.

## Docs impact

**Minor.** `.env.example` + `docs/deployment-guide.md` + 1 đoạn `docs/system-architecture.md`: 3 surface ≠ grading model. `model-pricing.ts` thêm Flash. README 1 câu nếu liệt kê env.

## Open questions

- Wokushop/`OPENAI_BASE_URL` có list `deepseek-v4-flash` không? Operator gate `/v1/models` trước prod — không block plan.
- Task 1 essay trên official DeepSeek chỉ thấy text đề, không pixel chart. Chấp nhận theo scope user. Rollback env: `LEARNING_CONTENT_MODEL=gpt-5.6-luna`.
- Hybrid Task 1 essay ở luna là scope cut — không làm trừ khi user đổi lock #4.

## Rollback

Set `LEARNING_CONTENT_MODEL=gpt-5.6-luna` (không được **unset** — unset = default Flash). Cache đã persist Flash không tự revert; force/prewarm lại nếu cần luna bytes. `git revert` nếu adapter gây 422.

## Red Team Review

### Session — 2026-08-17

Reviewers: in-session (Security / Failure Mode / Assumption Destroyer). Parallel `code-reviewer` + kongming skipped: Grok Build 402.

**Findings:** 6 (4 accepted, 2 rejected)
**Severity:** 0 Critical, 3 High, 3 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Early `OPENAI_API_KEY` throw blocks dedicated DeepSeek key | High | Accept | Phase 1, lock #9 |
| 2 | Node SDK: `thinking` top-level, not Python `extra_body` | High | Accept | Phase 2, lock #10 |
| 3 | Adapter needs `this.runtime.baseURL`, not SDK internals | Medium | Accept | Phase 1–2 |
| 4 | Unset env + new image = prod jumps Flash on cache miss | High | Accept (already Phase 3 deploy order) | Phase 3; no default-to-OPENAI_MODEL (breaks isolation) |
| 5 | Dual `max_tokens` + `max_completion_tokens` on custom gateway may 400 | Medium | Reject as design change | Phase 2 already has smoke fallback: drop `max_tokens` on custom if 400 |
| 6 | Flatten Task 1 essay loses chart pixels | Medium | Reject as scope cut | User asked all 3 Flash; documented; rollback env |

### Verification Results

- **Tier:** Standard (3 phases) — Fact Checker + Contract Verifier
- **Claims checked:** 12
- **Verified:** 11 | **Failed:** 0 | **Unverified:** 1 (live `/v1/models` — no secret)

Verified: `OPENAI_MODEL` at `writing-guide.service.ts:83`, `collocation.service.ts:62`, `sample-essay-framework.service.ts:55`; grading/rewrite/onboarding/extract also read it; `createGradingOpenAiClient` at `sample-essay-framework.service.ts:56`; `image_url` builders + tests; `max_completion_tokens` 3 call sites; empty colloc throw `:266`; no `LEARNING_CONTENT_*` in runtime code; `GUIDE_SCHEMA_VERSION` / `COLLOCATION_PROMPT_VERSION` / `IELTS_WRITING_FRAMEWORK_VERSION` have no model field.

### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, `phase-01-start.md`, `phase-02-completion-adapter-and-collocation-retry.md`, `phase-03-docs-operator-smoke-and-pricing.md`
- Decision deltas checked: 4 (key gate, thinking top-level, `this.runtime`, no fallback to `OPENAI_MODEL`)
- Reconciled stale references: Python `extra_body` removed from phase 2 and lock #3; early key throw called out in phase 1
- Unresolved contradictions: 0

### Session — 2026-08-17 (vibe reuse, 3 reviewers)

Reviewers: Security Adversary + Failure Mode Analyst + Assumption Destroyer (`code-reviewer`).

**Findings:** 16 unique after dedupe (4 accepted design/docs, 4 accepted claim/test cleanup, 8 rejected)
**Severity:** 0 leftover Critical after apply, 3 High accepted as docs/tests/safety, rest rejected or already locked

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Stale `extra_body` vs lock #10 top-level `thinking` | High | Accept | Phase 2; lock #10 unchanged |
| 2 | Official DeepSeek host + fallback `OPENAI_API_KEY` exfil | High | Accept | Phase 1 helper; lock #3 |
| 3 | Custom dual token fields gãy rollback luna (`max_tokens` ≠ reasoning) | High | Accept | Phase 2; lock #3 — custom chỉ `max_completion_tokens` |
| 4 | Official flatten test thiếu Task 2 string-only content | High | Accept | Phase 2 tests |
| 5 | Test factories `get() => 'test-value'` nuốt official URL | High | Accept | Phase 1–2 test factories |
| 6 | Claim dedicated-key boot cả Nest process sai | Medium | Accept (claim only) | Phase 1 wording |
| 7 | Flatten `Image URL:` ngoài untrusted envelope | Medium | Accept | Phase 2 flatten |
| 8 | Smoke POST thiếu auth/throttle notes | Medium | Accept | Phase 3 docs |
| 9 | Rollback “Unset” = nhảy Flash | Medium | Accept | Rollback wording |
| 10 | Cache persist Flash one-way | Medium | Accept (docs) | Rollback; lock #5 unchanged |
| 11 | Colloc retry cùng prompt + log success trước empty | Medium | Accept (narrow) | Phase 2: whitespace=empty; 1 retry line; log fail |
| 12 | SSRF allowlist `LEARNING_CONTENT_BASE_URL` | Critical | Reject | Cùng class `OPENAI_BASE_URL` (operator env, không user input) |
| 13 | Public GET unauth / user-as-canary | High | Reject | Lock #7 — existing call graph; không đổi public gen |
| 14 | Gửi `thinking` trên mọi host khi model Flash | Critical | Reject | Lock #3 — custom có thể 400 field lạ; official URL là escape |
| 15 | Đổi default code về luna / require env | Critical | Reject | Lock #1 + prior RT #4 — user isolation; pin luna là deploy order |
| 16 | Hybrid Task 1 essay ở lại vision / claim prompt chặn bịa | Medium | Reject scope; accept claim trim | Lock #4 giữ; bỏ câu “never invent chặn bịa” |

### Verification Results (reuse + re-grep)

- **Tier:** Standard
- **Claims checked:** 14
- **Verified:** 13 | **Failed:** 0 | **Unverified:** 1 (live `/v1/models` — no secret)
- Verified: constructors `writing-guide.service.ts:78-84`, `collocation.service.ts:57-63`, `sample-essay-framework.service.ts:53-59`; `createGradingOpenAiClient` `grading-openai-runtime.ts:34-40`; empty colloc `:264-267`; `max_completion_tokens` only today; SDK `max_tokens` deprecated / not compatible o-series (`completions.d.ts:1278-1281`); no `LEARNING_CONTENT_*` in runtime; version constants have no model field.

## Validation Log

### Session — 2026-08-17 (vibe --ship --beta --advice)

No new user interview. Plan already locked by issue #222 + prior design lock. Vibe reuse: only ask if a delta reverses an explicit user product decision. None of the accepted findings reverse “cả 3 surface Flash” / isolation env / no version bump.

Confirmed:
- Default code Flash + optional dedicated url/key
- Official host: flatten string + thinking disabled + `max_tokens` + dedicated key required
- Custom host: keep `image_url` + `max_completion_tokens` only + no `thinking`
- Rollback = set luna, not unset
- Public GET / admin / prewarm call graph unchanged

### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, `phase-01-start.md`, `phase-02-completion-adapter-and-collocation-retry.md`, `phase-03-docs-operator-smoke-and-pricing.md`
- Decision deltas checked: 5 (no extra_body; official key required; custom token field only `max_completion_tokens`; official tests string content; rollback wording)
- Reconciled stale references: Phase 2 Context/Risk `extra_body` and dual-token custom path; rollback “Unset”
- Unresolved contradictions: 0

<!-- slug: learning-content-deepseek-v4-flash -->

