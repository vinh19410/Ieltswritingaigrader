---
title: "Rewrite after grade uses DeepSeek"
description: "Sau khi chấm xong, POST /grading/:id/rewrite dùng DeepSeek Flash; grading giữ OPENAI_MODEL."
status: completed
priority: P1
effort: 6h
issue: 240
branch: develop
tags: [backend, api, grading, rewrite, deepseek]
blockedBy: []
blocks: []
created: 2026-08-23
---

# Rewrite after grade uses DeepSeek

## Overview

`POST /grading/:submissionId/rewrite` (chạy sau khi chấm, UI `useQuery` auto-fetch) chuyển **text rewrite** sang `deepseek-v4-flash` qua runtime `LEARNING_CONTENT_*` sẵn có. Grading T1/T2 **giữ** `OPENAI_MODEL` / `OPENAI_MODEL_TASK1`. Task 1 `verified_visual` **giữ** official OpenAI vision — Flash text-only, `image_url` → 400.

## Scope Challenge

HOLD SCOPE. Không `--yagni`.

- Existing: 3 learning surfaces đã DeepSeek (`resolveLearningContentRuntime`, default `deepseek-v4-flash`). HEAD rewrite + grading + onboarding = `OPENAI_MODEL`. Dirty WIP kéo grading/onboarding sang learning; extract/inventory chỉ pin vision official OpenAI.
- Requested: API rewrite **sau khi chấm xong** dùng DeepSeek. Deliver đủ. Không đổi grading.
- Complexity: ~6 file keep/adapt + 2 file revert + tests + docs. 0 Nest module mới. 3 phase.

## Advice supervision

Host session = Grok (`xai-oauth/grok-4.6`). `--advice` **không pin** Fable/Sol.

| Checkpoint | Result |
|---|---|
| After research | Kongming MCP/`codex exec` fail (`gpt-5.6-sol` 502). Same-model **GO hybrid / NO-GO WIP grading**. Next risk: một mock chung hai client. |
| After design | Same-model: hybrid GO. Red-team sau đó **đảo** “keep extract/inventory vision pin” — unshipped provider migration, ngoài request. |
| After red-team | 3 reviewers. Accept wording/file-map/factory/docs/smoke. Reject REWRITE_* env, cache gate mới, harden helper dùng chung, quota, extra_body. |

## Locked decisions

| # | Decision | Do not |
|---|---|---|
| 1 | Reuse `LEARNING_CONTENT_MODEL` / `LEARNING_CONTENT_BASE_URL` / `LEARNING_CONTENT_API_KEY`. Default code Flash. | Thêm `REWRITE_*`. Fallback model về `OPENAI_MODEL`. Flip `OPENAI_MODEL`. |
| 2 | Text rewrite (Task 2 + Task 1 `text_only` / `unverifiable`) = `resolveLearningContentRuntime` + `buildLearningContentCompletionParams`. | Gửi `image_url` lên official Flash. Dùng `deepseek-v4-flash-vision-exp`. |
| 3 | Task 1 `verified_visual` = `resolveVisionRuntime` (official `api.openai.com`, `OPENAI_MODEL_TASK1` \|\| `OPENAI_MODEL` \|\| luna). `hasVisual` chọn client/model. | Flatten chart URL thành string rồi stamp `verified_visual`. Inventory-text thay pixel trong plan này. |
| 4 | Grading + onboarding + extract + inventory + watermark **giữ HEAD**. Revert WIP trên các file đó. Vision pin **chỉ** trong rewrite service. | Commit grading/onboarding → Flash. Đổi host extract/inventory/watermark trong PR này. |
| 5 | Không bump `IELTS_WRITING_FRAMEWORK_VERSION`. Cache rewrite không đọc model — luna HIT sống. Fresh grade (không cache) → DeepSeek text. | Invalidate fleet. Nhét model vào cache gate. |
| 6 | Official host: `thinking: { type: 'disabled' }`, `max_tokens` 12000, string content, dedicated `LEARNING_CONTENT_API_KEY`. Repair sẵn (initial+1) đủ empty-JSON bug. | `max_completion_tokens` trên `api.deepseek.com`. Thinking default on. Gửi `OPENAI_API_KEY` sang DeepSeek. |
| 7 | Không đổi `POST /grading/:submissionId/rewrite`, quota, UI fetch. | Endpoint mới. Auto-rewrite trong `gradeEssay`. |

## Research

| Report | Verdict |
|---|---|
| [scout](./reports/scout-rewrite-routing.md) | HEAD matrix + WIP over-scope + cache không đọc model. |
| [librarian](./reports/researcher-deepseek-rewrite.md) | Official Flash text-only; reuse `LEARNING_CONTENT_*`; hybrid visual bắt buộc. |

Official: https://api-docs.deepseek.com/ · JSON https://api-docs.deepseek.com/guides/json_mode · Thinking https://api-docs.deepseek.com/guides/thinking_mode · Vision https://api-docs.deepseek.com/guides/vision · Chat Completions https://api-docs.deepseek.com/api/create-chat-completion

## Cross-Plan Dependencies

| Rel | Plan | Note |
|---|---|---|
| Predecessor (shipped) | `260817-2058-learning-content-deepseek-v4-flash` | Isolated 3 learning surfaces. Non-goal lúc đó = rewrite. Plan này **mở** non-goal đó, không `blockedBy`. |
| Context (shipped) | `260811-2018-task-2-full-essay-rewrite-reliability-parity-with-task-1` | Repair mapper + recenter. Không đụng. |
| Stale pending | nhiều plan grading cũ `status: pending` dù đã ship | Không overlap file ownership. Không `blocks`. |

`blockedBy` / `blocks`: rỗng.

## Phases

| Phase | Name | Status |
|---|---|---|
| 1 | [Wire rewrite dual-runtime + revert over-scope](./phase-01-start.md) | Pending |
| 2 | [Tests for rewrite model routing](./phase-02-tests-for-rewrite-model-routing.md) | Pending |
| 3 | [Docs, env comments, operator smoke](./phase-03-docs-env-and-operator-smoke.md) | Pending |

1 → 2 → 3 sequential. Phase 3 docs có thể soạn sau khi phase 1 env comments ổn.

## Success Criteria

- [ ] Fresh Task 2 rewrite (**cache miss / grade mới**) gọi `deepseek-v4-flash` khi `LEARNING_CONTENT_MODEL` unset hoặc Flash
- [ ] Fresh Task 1 `unverifiable` / `text_only` cùng learning runtime; **không** `image_url`
- [ ] Task 1 `verified_visual` gọi vision client official OpenAI + `image_url` + `max_completion_tokens`
- [ ] `GradingService` vẫn `resolveModelForTask` + `OPENAI_MODEL` / `OPENAI_MODEL_TASK1`
- [ ] Onboarding + extract + inventory + watermark không đổi so với HEAD
- [ ] Official DeepSeek: `max_tokens`, thinking disabled, string content, require `LEARNING_CONTENT_API_KEY`
- [ ] Cached rewrite đủ metadata vẫn HIT (không regen) — DeepSeek **chỉ** miss/fresh
- [ ] `pnpm --filter @writebuddy/api` typecheck + focused rewrite/runtime tests xanh

## Non-goals

Đổi grading/onboarding model. Endpoint mới. Bump framework version. Invalidate cache luna. `deepseek-v4-flash-vision-exp`. UI đổi model. Prompt schema. Đổi host extract/inventory/watermark (ngoài revert WIP → HEAD).

## Docs impact


## Rollback

Set **cặp** `LEARNING_CONTENT_MODEL` + `LEARNING_CONTENT_BASE_URL` + key của host list được model đó. Chỉ SET `LEARNING_CONTENT_MODEL=gpt-5.6-luna` khi URL còn `api.deepseek.com` → 4xx (guide + colloc + sample + text rewrite). Không **unset** model (unset = Flash). Vision T1 rewrite không đổi. Cache đã persist không tự revert.

## Open questions

None blocking. Hybrid T1-visual-on-OpenAI là constraint official Flash, không phải scope cut.

## WIP file map (cook)

| Path | Action |
|---|---|
| `grading-rewrite.service.ts` | Keep dual-runtime |
| `grading-rewrite-generation.ts` | Keep text adapter split |
| `grading-openai-runtime.ts` + `.test.ts` | Keep `resolveVisionRuntime` **chỉ** cho rewrite visual |
| `grading-rewrite.service.test.ts` | Rewrite factory + split mocks |
| `grading-rewrite-generation.test.ts` | Add official/visual cases (file HEAD clean) |
| `grading.service.ts` | Revert HEAD |
| `onboarding.service.ts` | Revert HEAD |
| `file-extraction.service.ts` | Revert HEAD |
| `task1-visual-inventory.service.ts` | Revert HEAD |
| `remove-watermark-via-gpt-image-2.ts` | Revert HEAD (out of PR) |
| `writing-questions.controller.ts` | Revert / omit (out of PR) |
| `.env.example` / `deployment-guide.md` / `system-architecture.md` / `model-pricing.ts` | Comments khớp lock #4 |

Không `git add -A`.

## Red Team Review

### Session — 2026-08-23

Reviewers: Security Adversary, Failure Mode Analyst, Assumption Destroyer.
Reports: `reports/red-team-security-adversary.md`, `reports/red-team-failure-mode-analyst.md`, `reports/red-team-assumption-destroyer.md`

**Findings:** 24 raw → 15 unique after dedupe (8 accepted, 7 rejected)
**Severity leftover after apply:** 0 Critical blocking cook

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| 1 | Rollback chỉ flip model khi URL còn DeepSeek | Critical | Accept (runbook pair). Reject `REWRITE_*` env | plan Rollback; Phase 3 |
| 2 | Cache ignore model → title sai với kết quả cũ | High | Accept wording: DeepSeek = miss/fresh only | Success; Phase 3 smoke |
| 3 | Factory `get()=>test-value` không tồn tại; shared mock | High | Accept | Phase 2 |
| 4 | 14 dirty files ≠ ownership | High | Accept keep/revert table | WIP file map |
| 5 | Keep extract/inventory/watermark vision pin = scope creep | Critical | Accept revert HEAD | lock #4; Phase 1 |
| 6 | Phase 3 phantom architecture sentence | Medium | Accept cite `:322` | Phase 3 |
| 7 | Official asserts trên `:310`/`:524` | High | Accept dedicated official tests | Phase 2 |
| 8 | Smoke `/models` + grade cũ false-green | Medium | Accept `/v1/models` + grade mới + grep gate | Phase 3 |
| 9 | Constructor throw DoS nếu thiếu key | High | Accept deploy pin / env example. Reject lazy-init | Phase 1 risk; Phase 3 env |
| 10 | Trailing-dot / HTTP host bypass | Critical | Reject | Helper operator-env, cùng class learning đã ship |
| 11 | Key phải ≠ `OPENAI_API_KEY` | High | Reject | Presence-only là contract learning |
| 12 | `thinking` phải `extra_body` | Critical | Reject | Node top-level verified plan #222 lock #10 + adapter tests |
| 13 | inFlight identity / re-resolve source on HIT | Med/High | Reject | Pre-existing; lock #5 no cache change |
| 14 | Quota burn on rewrite fail | High | Reject | Lock #7 freeze quota |
| 15 | Fail-closed nếu URL unset / harden helper | High | Reject | Shared learning helper; docs pin URL |

**Accept rationale:** F1-runbook, F2-wording, F3/F7 factory, F4 map, F5 scope, F6/F8 docs, F9 deploy pin — verified `file:line` trong reports.

**Reject rationale:** F10/F11/F15 = harden `resolveLearningContentRuntime` ngoài request (learning đã ship). F12 = `extra_body` là Python; Node adapter + tests cấm. F13/F14 = hành vi sẵn, không mở lock #5/#7.

### Whole-Plan Consistency Sweep

- Files reread: `plan.md`, `phase-01-start.md`, `phase-02-tests-for-rewrite-model-routing.md`, `phase-03-docs-env-and-operator-smoke.md`
- Decision deltas: vision pin only-in-rewrite; cache-miss-only DeepSeek; pair rollback; factory rewrite; cook file table
- Reconciled: lock #4, success #5, Phase 1 revert list, Phase 2 factory, Phase 3 `:322`
- Unresolved contradictions: 0


<!-- slug: rewrite-after-grade-uses-deepseek -->
