# Tester Report — official ship v0.0.48

**Date:** 2026-08-18 09:55 +0700  
**Branch:** `develop` HEAD `c86053f` vs `origin/main`  
**Window:** 28 commits / 151 files (khớp context promote)  
**Version:** root `0.0.48` (web/api package.json vẫn `0.0.41`)  
**Mode:** Full workspace gate (official promote). Không e2e. Không sửa source. Không commit. Không `pnpm install`.

CWD: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader`  
Node `v24.15.0` / pnpm `11.2.2` / turbo `2.9.14`

## Diff-aware mode: analyzed 151 changed files

Official ship → **full suite** (auto-escalate: config/docs + window lớn + explicit gate). Không chạy subset.

Ship-window themes (đã có test trên beta PRs; gate này là combined):

- admin question edit page
- generate/review AI surfaces
- linked 3-tab regenerate
- DeepSeek V4 Flash learning-content isolation
- questions list `submissionCount`

`@writebuddy/blog` không có script `test`. E2E Playwright **không chạy** (theo brief).

## Test Results Overview

| Command | Tests | Pass | Fail | Skip | Duration |
|---------|-------|------|------|------|----------|
| `CI=true TURBO_UI=stream pnpm test` | 1330 | 1330 | 0 | 0 | 48.975s wall |
| ↳ `@writebuddy/contracts:test` | 120 | 120 | 0 | 0 | 1.633s |
| ↳ `@writebuddy/web:test` | 202 | 202 | 0 | 0 | 4.731s |
| ↳ `@writebuddy/api:test` | 1008 | 1008 | 0 | 0 | 11.453s |
| ↳ `@writebuddy/contracts:build` (test dep) | — | success | 0 | — | cache hit |
| `CI=true TURBO_UI=stream pnpm run typecheck` | 5 tasks | 5 | 0 | — | 7.331s |

Turbo test: **4 successful / 4 total**, 1 cache hit (contracts build), 3 test cache miss. Exit 0.  
Turbo typecheck: **5 successful / 5 total** (contracts typecheck + blog typecheck + contracts build cache hit; api/web typecheck cache miss). Exit 0.

Không flake. 1 lần chạy. Không re-run.

## Coverage Metrics

Không đo `--experimental-test-coverage`. Workspace **không có** coverage gate 80%+.  
Không suy coverage từ lần chạy này.

## Failed Tests

None.

API log có stack `SampleEssayFrameworkService.generateEntry` (`sample-essay-framework.service.test.ts:404`) — expected rethrow path, suite vẫn `fail 0`.

## Performance Metrics

- Full turbo test wall **48.975s**. Package durations: contracts 1.6s, web 4.7s, api 11.5s.
- Slowest (pass, không block):
  - `WritingGuideService` suite **1781ms** (regen/stale-cache cases 219–546ms)
  - `stampWritingFrameworkBaseline` **844ms**
  - web `HighlightedRewrite` **253ms**, `ResultActionsSection` **204ms**
- Typecheck wall **7.331s**.
- Không leak/resource issue quan sát được.

## Build Status

| Check | Result | Notes |
|-------|--------|-------|
| `pnpm test` (`turbo run test`) | **PASS** | 1330/1330 |
| `pnpm run typecheck` | **PASS** | 0 TS errors |
| Playwright e2e | skipped | theo brief |
| `pnpm run check` / `test:ci` / `test:deploy-workflow` | not run | ngoài scope brief |
| `pnpm install` | not run | `node_modules` sẵn |

Blog typecheck: **0 errors**. Cache replay hiện `ts(6385)` `z` deprecated trong `apps/blog/src/content.config.ts` + 4 astro `is:inline` JSON-LD hints. Astro summary: `0 errors / 0 warnings / 14 hints`. Không fail gate.

## Critical Issues

None blocking.

## Recommendations

1. Promote `develop` → `main` trên unit+typecheck gate này.
2. Giữ e2e ngoài gate (chưa có spec theo README).
3. Optional follow-up: blog `z` deprecation + JSON-LD `is:inline` hints — không chặn ship.
4. `test:deploy-workflow` không nằm trong brief; chỉ chạy nếu CI `test:ci` là hard gate.

## Next Steps

1. Tester official gate xanh — tiếp tục ship (review / merge develop→main / tag 0.0.48).
2. Không cần re-run trừ dirty tree sau bump khác.

## Unresolved questions

- `test:ci` (`test` + `test:deploy-workflow` + `check`) có bắt buộc cho promote này không? Brief chỉ yêu cầu `pnpm test` + `typecheck`.
- web/api package.json vẫn `0.0.41` trong khi root `0.0.48` — có chủ ý không?
