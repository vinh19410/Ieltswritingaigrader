# Tester Report — official ship v0.0.50

**Date:** 2026-08-18 17:04 +0700  
**Branch:** `develop` HEAD `4187883` vs `origin/main` `bf0293e`  
**Window:** 8 commits / 91 files (`+10270 / −231`)  
**Version:** root `0.0.50` (web/api package.json vẫn `0.0.41`; blog/contracts `0.0.1`)  
**Mode:** Full workspace gate (official promote). Không e2e. Không sửa source. Không commit. Không `pnpm install`.

CWD: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader`  
Node `v24.15.0` / pnpm `11.2.2` / turbo `2.9.14`  
Working tree: clean. `develop` local ahead 2 vs `origin/develop` (merge `origin/main` vào `develop`).

## Diff-aware mode: analyzed 91 changed files

Official ship → **full suite** (auto-escalate: `package.json` + window lớn + explicit gate). Không chạy subset.

Ship-window themes (đã merge beta; gate này là combined):

- #225/#227 writing-guide EN leak (`checkGuideTeacherLanguage`, generate-path không persist English)
- #228/#229 Task 1 visual inventory (fail-closed, text inventory, no image_url)
- #226/#230 Task 2 sample templates + cohesion (`selectTask2SampleTemplate`)

Commits `origin/main..HEAD`:

- `4187883` Merge remote-tracking branch `origin/main` into `develop`
- `f830ec0` Merge PR #230 Task 2 sample templates + cohesion
- `d90ba43` feat(api): type-aware Task 2 sample templates and cohesion
- `61fb2a2` docs(plan): add Task 2 sample templates and cohesion
- `a5530b7` Merge PR #229 Task 1 image-grounded
- `b9d3e6e` fix(api): ground Task 1 learning surfaces on a visual inventory
- `ecb686b` Merge PR #227 writing-guide English leak
- `ff12c14` fix(writing-guide): block English teacher-hint persist on generate

`@writebuddy/blog` không có script `test`. E2E Playwright **không chạy** (theo brief).

## Test Results Overview

| Command | Tests | Pass | Fail | Skip | Duration | Exit |
|---------|-------|------|------|------|----------|------|
| `CI=true TURBO_UI=stream pnpm test` | 1388 | 1388 | 0 | 0 | 50.351s wall | 0 |
| ↳ `@writebuddy/contracts:test` | 120 | 120 | 0 | 0 | 1.633s | 0 |
| ↳ `@writebuddy/web:test` | 202 | 202 | 0 | 0 | 3.226s | 0 |
| ↳ `@writebuddy/api:test` | 1066 | 1066 | 0 | 0 | 11.180s | 0 |
| ↳ `@writebuddy/contracts:build` (test dep) | — | success | 0 | — | cache hit | 0 |
| `CI=true TURBO_UI=stream pnpm run typecheck` | 5 tasks | 5 | 0 | — | 5.764s | 0 |

Turbo test: **4 successful / 4 total**, **4 cached / 4 total** (`>>> FULL TURBO`). Exit 0.  
Turbo typecheck: **5 successful / 5 total**. Cached 3/5 (`contracts:build`, `contracts:typecheck`, `blog:typecheck`). Cache miss: `api:typecheck`, `web:typecheck`. Exit 0.

So với v0.0.48: **1330 → 1388** (+58, toàn API `1008 → 1066`). contracts 120 / web 202 giữ nguyên.

Không flake. 1 lần chạy. Không re-run. Không `--force` (command đúng brief; turbo hash khớp).

## Coverage Metrics

Không đo `--experimental-test-coverage`. Workspace **không có** coverage gate 80%+.  
Không suy coverage từ lần chạy này.

## Failed Tests

None.

API log có stack `SampleEssayFrameworkService.generateEntry` (`sample-essay-framework.service.ts:206`) — expected rethrow khi collocation provider down; suite vẫn `fail 0`. Replay path trỏ worktree cũ `.../worktrees/Ieltswritingaigrader-226-task2-sample-templates-cohesion/` vì **cache replay**, không phải fail.

Các Nest WARN/ERROR (Clerk/Resend/R2/timeout/mongo) là expected error-path tests. `fail 0`.

## Performance Metrics

- Full turbo test wall **50.351s** (FULL TURBO cache replay). Package durations (replayed): contracts 1.6s, web 3.2s, api 11.2s.
- Slowest (pass, không block):
  - `WritingGuideService` suite **1824ms** (regen/stale-cache 235–463ms)
  - `stampWritingFrameworkBaseline` **876ms** (pin/fail-closed 233–366ms)
  - web `HighlightedRewrite` **220ms**
- Typecheck wall **5.764s**.
- Không leak/resource issue quan sát được.

## Build Status

| Check | Result | Notes |
|-------|--------|-------|
| `pnpm test` (`turbo run test`) | **PASS** | 1388/1388, exit 0 |
| `pnpm run typecheck` | **PASS** | 5/5 tasks, 0 TS errors, exit 0 |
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
5. Push merge `origin/main` → `develop` (`4187883`) trước/kèm promote nếu remote `develop` còn ahead-2.

## Next Steps

1. Tester official gate xanh — tiếp tục ship (review / merge develop→main / tag 0.0.50).
2. Không cần re-run trừ dirty tree sau bump khác.

## Unresolved questions

- `test:ci` (`test` + `test:deploy-workflow` + `check`) có bắt buộc cho promote này không? Brief chỉ yêu cầu `pnpm test` + `typecheck`.
- web/api package.json vẫn `0.0.41` trong khi root `0.0.50` — có chủ ý không?
- Turbo test **toàn cache hit** (hash khớp, kể cả từ worktree #226). Có cần `--force` live re-exec trước tag không? Brief không yêu cầu.
