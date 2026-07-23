# Code Review — Admin Ops Console v1 (issue #66)

**Branch:** `feat/issue-66-admin-ops-console`  
**Worktree:** `/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-issue-66-admin-ops-console`  
**Issue:** https://github.com/vinh19410/Ieltswritingaigrader/issues/66  
**Date:** 2026-07-23  
**Reviewer posture:** production-readiness / trust-boundary  

## Code Review Summary

### Scope
- **Files (core):**
  - API: `apps/api/src/auth/admin.guard.ts`, `admin-user-ids.ts`, `admin.guard.test.ts`, `admin-user-ids.test.ts`, `auth.module.ts`
  - API: `apps/api/src/admin/admin.controller.ts`, `admin.module.ts`
  - API: `apps/api/src/ai-usage-log/ai-usage-stats.controller.ts`, `ai-usage-log.module.ts`
  - API: `apps/api/src/feedback/feedback.service.ts`, `feedback.service.test.ts`
  - Contracts: `packages/contracts/src/feedback-contracts.ts`, `test/feedback-contracts.test.ts`
  - Web: `routes/admin.tsx`, `routes/admin/index.tsx`, `routes/admin/feedback.tsx`, `routeTree.gen.ts`
  - Web: `admin-shell.tsx`, `admin-gate.tsx`, `admin-usage-dashboard.tsx`, `admin-feedback-inbox.tsx`, `api-client.ts`
  - Docs/env: `docs/deployment-guide.md`, `.env.example`, `apps/api/.env.example`
- **Focus:** security gate, fail-closed allowlist, XSS, contracts, student regression, AC completeness
- **Scout findings:** usage-stats harden path; dual `@Controller('admin')`; client gate UX-only; student shell unchanged; feedback plain-text render

### Overall Assessment
Implementation matches locked design: fail-closed env allowlist, class-level `AuthGuard`+`AdminGuard` on all `/admin/*`, separate web shell, plain-text feedback, deploy env documented in primary guide. No Critical trust-boundary hole found in reviewed surface. A few Important/Minor gaps remain (ops runbook completeness, query validation hygiene, AdminGate error UX).

### Critical Issues
**None.**

Verified:
| AC | Evidence | Result |
|---|---|---|
| AdminGuard after AuthGuard on `/admin/*` | `admin.controller.ts:17-18`, `ai-usage-stats.controller.ts:7-8` class-level `@UseGuards(AuthGuard, AdminGuard)` | Pass |
| Non-admin → 403 | `admin.guard.ts:25-27` `ForbiddenException` | Pass |
| Empty/missing allowlist fail-closed | `admin-user-ids.ts:6-8`, tests `admin.guard.test.ts:41-55` | Pass |
| No browser allowlist | `admin-gate.tsx` uses `GET /admin/me` only; `AdminMeResponse = { ok: true }` | Pass |
| Student nav no admin | `app-sidebar-menu.tsx` navigationItems has no `/admin`; post-login still `/questions` (`routes/index.tsx:16`) | Pass |
| Feedback plain text (no HTML) | `admin-feedback-inbox.tsx:104-107` React text children; no `dangerouslySetInnerHTML` | Pass |
| Usage filters from/to/model + totals/table | `admin-usage-dashboard.tsx` | Pass |
| Deploy docs ADMIN_USER_IDS | `docs/deployment-guide.md:110-112`, both `.env.example` | Pass (primary); runbook gap below |

### High Priority (Important)

#### I1. VPS runbook env checklist thiếu `ADMIN_USER_IDS`
- **Where:** `docs/docker-hub-vps-deploy-runbook.md:112-129` (“Important runtime keys”)
- **Why:** Ops hay dùng runbook khi edit `/opt/writebuddy/.env`. Guide chính có key; runbook không → risk ship image mà quên set allowlist (fail-closed → “admin broken”) hoặc tribal knowledge.
- **Impact:** ops friction / beta enable miss; **không** open security hole (fail-closed).
- **Fix:** thêm `ADMIN_USER_IDS=` + 1 dòng fail-closed + restart note vào list runtime keys; sync `Last updated`.

#### I2. `GET /admin/usage-stats` không dùng `usageStatsQuerySchema`; `model` gán thẳng vào Mongo match
- **Where:** `ai-usage-stats.controller.ts:12-24`, `ai-usage-stats.service.ts:21-23`
- **Why:** Contract `usageStatsQuerySchema` (`usage-stats-contracts.ts:3-7`) tồn tại nhưng controller bỏ qua; chỉ `Date.parse` cho from/to. `@Query('model')` có thể nhận object qua nested query (`model[$gt]=…`) → operator injection vào `$match`.
- **Impact:** **admin-only** sau harden; attacker đã admin gần như xem full stats bằng omit filter. Risk thực tế thấp, nhưng surface production nên coerce `z.string()`.
- **Fix:** `usageStatsQuerySchema.safeParse(query)` hoặc `typeof model === 'string'`; reject non-string.

#### I3. Không có test gắn guard ↔ controller composition
- **Where:** tests cover `AdminGuard` unit + parser + feedback list service/contracts; **không** assert `AiUsageStatsController` / `AdminController` metadata / e2e 403.
- **Why:** regression dễ nếu ai đó bỏ `AdminGuard` khỏi class decorator.
- **Impact:** hole cũ (any signed-in → usage-stats) có thể tái mở mà CI unit guard vẫn xanh.
- **Fix (minimal):** 1 test đọc metadata `Guards` của 2 controllers, hoặc 1 light e2e/supertest 403.

### Medium Priority

#### M1. `AdminGate` treat mọi error như non-admin redirect
- **Where:** `admin-gate.tsx:25-33`
- **Why:** network/5xx → `navigate('/questions')` không message. Operator nghĩ “không phải admin”.
- **Fix:** 403/401 → `/questions`; khác → inline error + retry, không redirect.

#### M2. `AdminGate` block render khi `isFetching`
- **Where:** `admin-gate.tsx:37`
- **Note:** global `refetchOnWindowFocus: false` (`query-client.ts:6`) giảm risk. Vẫn flash spinner khi remount + stale refetch.
- **Fix:** chỉ `isPending`/`isLoading` (first load).

#### M3. Feedback list không validate row shape từ Mongo
- **Where:** `feedback.service.ts:63-74`
- **Why:** doc hỏng (thiếu `type`/`message`) vẫn serialize; client table render partial.
- **Fix (optional v1):** skip/log invalid rows; không block ship.

### Low Priority

#### L1. Date filter local TZ → ISO; aggregation `$dateToString` UTC
- **Where:** `admin-usage-dashboard.tsx:17-24`, `ai-usage-stats.service.ts:30`
- **Impact:** biên ngày có thể lệch 1 bucket theo TZ — pre-existing pattern; OK beta VN ops.

#### L2. Không unit test pure helpers `dayStartIso`/`dayEndIso`
- Plan TDD optional; typecheck + manual smoke đủ v1.

#### L3. Optional subtle admin entry (plan) không ship
- Explicit non-required; operators dùng URL `/admin` — OK.

### Edge Cases (scout)

| Edge | Result |
|---|---|
| Missing `ADMIN_USER_IDS` prod | Fail-closed 403 all admin — safe |
| Non-admin deep link `/admin/feedback` | Gate 403 → `/questions`; API also 403 |
| Unauthenticated `/admin` | Client → sign-in; API AuthGuard 401 |
| Stored XSS in feedback.message | Mitigated — React text node |
| Allowlist leak to client | No — me returns `{ ok: true }` only |
| Student post-login | Unchanged `/questions` |
| Student FAB `POST /feedback` | Unchanged `FeedbackController` AuthGuard only |
| Onboarding block admin | Admin layout root-level, no `OnboardingGuard` |
| Concurrent feedback insert during list | total/items mild skew — acceptable |
| Guard allowlist hot-reload | Constructor snapshot — restart (documented) |

### Positive Observations (risk calibration)
- Class-level guards trên **cả hai** admin controllers (tránh method-only miss — plan RT2).
- `parseAdminUserIds` pure + tests (empty, trim, empty tokens).
- Feedback inbox comment + plain-text markup intentional anti-XSS.
- Modules import `AuthModule` where AdminGuard used (`AdminModule`, `AiUsageLogModule`).
- Pagination clamp server-side (`listForAdmin` max 50) + contract max 50.

### Acceptance criteria checklist

| # | Criterion | Status |
|---|---|---|
| 1 | AdminGuard after AuthGuard; non-admin 403 | **Met** |
| 2 | ADMIN_USER_IDS CSV; empty/missing fail-closed | **Met** |
| 3 | Web `/admin/*` separate; non-admin redirect; student nav clean | **Met** |
| 4 | Usage/Cost from/to/model; totals + table | **Met** |
| 5 | Feedback inbox paginated plain-text | **Met** |
| 6 | Tests guard allow/deny; feedback contract; typecheck | **Mostly met** (guard+contract tests present; typecheck not re-run in this review session) |
| 7 | Deploy docs ADMIN_USER_IDS | **Met** on `deployment-guide` + env examples; **gap** on VPS runbook (I1) |

### Recommended Actions
1. **Before merge (cheap):** I1 — add `ADMIN_USER_IDS` to runbook runtime keys.
2. **Before merge (cheap):** I2 — coerce/validate `model` as string (and ideally full query schema).
3. **Nice before merge:** I3 — one composition/metadata test for guards on admin controllers.
4. **Follow-up:** M1 AdminGate error UX.

### Metrics (static)
- Type Coverage: N/A (not executed this review)
- Test Coverage (touched critical paths): Guard unit yes; parser yes; feedback list service yes; contracts yes; controller HTTP 403 no
- Linting Issues: not run this session

### Verdict

**request-changes** (light)

Không block vì Critical security regression; block nhẹ vì:
1. Ops runbook (primary VPS checklist) thiếu `ADMIN_USER_IDS` trong khi đây là enable path production (I1).
2. usage-stats query validation hygiene trên endpoint vừa được nâng thành admin surface (I2) — fix nhỏ, nên ship cùng PR.

Nếu I1+I2 land trong PR này (hoặc accept I2 pre-existing explicit), có thể **approve**.

### Unresolved Questions
- Typecheck/test suite **chưa chạy** trong session review (no shell tool) — lead nên `pnpm --filter @writebuddy/api test` (auth+feedback) + workspace typecheck trước merge.
- Có cần update `docs/system-architecture.md` 1 câu về AdminGuard? Phase 4 optional — không block.
