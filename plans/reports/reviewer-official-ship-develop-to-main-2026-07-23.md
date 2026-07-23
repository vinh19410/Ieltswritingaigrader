# Pre-Landing Review — official ship develop → main

**Date:** 2026-07-23  
**Range:** `origin/main...HEAD` (`320ae9c`…`7256bfe`)  
**Scope:** Admin Ops Console (#66/#67/#68) + IELTS writing framework / sample + rewrite (#69/#70)  
**Product diff:** ~118 files, +8123/−512 (apps/packages/docs/scripts/.github)  
**Model:** two-pass checklist (`base` + `api` + `web-app`)  
**Posture:** production-readiness; evidence-based; no fixes applied  

## Scope

| Area | Paths |
|------|--------|
| Admin | `apps/api/src/auth/admin*`, `apps/api/src/admin/*`, `ai-usage-stats*`, `feedback.service`, web `/admin/*` |
| Env | `apps/api/src/app.module.ts` envFilePath fix, deploy docs |
| Grading framework | rewrite path modularization, structure validator, sample cache-only + prewarm, deploy workflow |
| Evals | `grading-evals/*` (gate/baseline tooling — not runtime) |

## Scout findings (edge cases)

| Edge | Result |
|------|--------|
| Admin allowlist empty | Fail-closed 403 — verified `admin-user-ids.ts`, `admin.guard.test.ts` |
| Pre-ship hole: any signed-in → `/admin/usage-stats` | **Fixed** by adding `AdminGuard` |
| Nested query `model[$gt]` Mongo operator | **Fixed** string coerce in `ai-usage-stats.controller.ts` |
| Feedback XSS | React text children only — OK |
| Sample public path | Cache-only; missing active entry → 503 (not on-demand gen) |
| Deploy prewarm all published Qs | Fail-closed refuse deploy; first activate expensive |
| Rewrite multi-instance race | Mongo CAS on `fullEssayRewrite` + in-process `inFlight` |
| **Partial collocations under enforceFramework** | **Breaks length-10 contract + cache hit path** |

## Overall assessment

Admin surface is fail-closed and correctly dual-guarded. Sample-essay paid work moved off request path with deploy-owned prewarm — intentional.  
**One production-critical contract/cache defect in the rewrite path blocks ship** until fixed: framework mode can persist 5–9 collocations while all cache/replay contracts still require exactly 10 → silent cache misses → re-bill OpenAI + re-consume quota on every rewrite call.

Tester suite GREEN (`tester-2026-07-23-ship-develop-main-full-suite.md`) does **not** cover this path (unit tests still use full-10 match cases).

---

## Pre-Landing Review: 8 issues (1 critical, 7 informational)

### CRITICAL (blocking)

- [`apps/api/src/grading/grading-generated-rewrite-response.ts:102-133`](apps/api/src/grading/grading-generated-rewrite-response.ts)  
  **Problem:** Under `enforceFramework: true` (live rewrite via `generateValidatedGradingRewrite`), parser accepts `matchedCollocations.length >= 5` and returns/persists a **partial** list. Public contract still requires **exactly 10**:
  - `packages/contracts/src/grading-contracts.ts` — `improvedEssayCollocationsSchema` / `gradingRewriteResponseSchema` / `generatedGradingRewriteResponseSchema` all `.length(10)`
  - `apps/api/src/grading/grading-rewrite-cache.ts:41` — cache hit only when `length === 10 && missingPhrases === 0`
  - `improvedEssayCollocationsCacheSchema` — `.length(10)` so partial rows fail parse
  - `apps/api/src/submissions/submission-rewrite-cache.ts:36` — replay also requires 10  

  **Impact in production:** First successful rewrite that drifts 1–5 collocation phrases (common LLM behavior) persists 5–9 items → every later `POST .../rewrite` **misses cache**, re-calls provider (up to 2 attempts), re-reserves **quota** (`TierAwareQuotaGuard` + release only when `providerStarted === false`). Cost + quota burn loop; submission history may hide rewrite replay. Contract lie vs runtime shape.

  **Recommended fix (pick one, apply end-to-end):**
  1. **Strict (preferred if product still wants 10):** under framework, reject unless `matchedCollocations.length === 10` (same as non-framework). Remove partial-accept branch. Or  
  2. **Widen contract:** change collocation schemas to `.min(5).max(10)`, update cache + submission replay + prompt rules + web display tests; always persist only matched phrases consistently.

  Add regression test: enforceFramework with 7 matched phrases → either hard fail **or** cache hit on second `generateFullEssayRewrite` without second provider call.

### INFORMATIONAL (non-blocking)

- [`apps/web/src/app/components/admin-gate.tsx:26-35`](apps/web/src/app/components/admin-gate.tsx)  
  Every `meQuery` error (incl. 5xx/network) redirects to `/questions`. Operators may think “not admin”. Prefer 401/403 → redirect; other → inline error + retry.

- [`apps/api/src/ai-usage-log/ai-usage-stats.service.ts:11-42`](apps/api/src/ai-usage-log/ai-usage-stats.service.ts)  
  No required date range / no result cap — full collection aggregate when filters empty. Admin-only; still watch cost as logs grow. Default last-N-days filter recommended later.

- **Guard composition regression risk**  
  Unit tests cover `AdminGuard`/`parseAdminUserIds` but no metadata/e2e asserting both `AdminController` and `AiUsageStatsController` keep `@UseGuards(AuthGuard, AdminGuard)`. One decorator slip reopens pre-#67 any-user cost leak.

- [`apps/api/src/writing-questions/sample-essay.service.ts:36-40`](apps/api/src/writing-questions/sample-essay.service.ts) + controller mapping to 503  
  After `activeVersion` set, new/edited published questions without matching `sampleEssayFrameworks[version]` return 503 until operator prewarm. Intentional; ops must re-run prewarm on catalog changes.

- [`.github/workflows/deploy-api.yml`](.github/workflows/deploy-api.yml) (`timeout-minutes: 15`, sequential `--apply --activate`)  
  First activate of `IELTS_WRITING_FRAMEWORK_VERSION` (`2026-07-23-v1`) generates **all** published questions; any Task1 with non-allowlisted image host fails whole deploy. Dry-run inventory on prod DB before first dispatch; ensure `R2_PUBLIC_URL` / `SAMPLE_ESSAY_IMAGE_HOSTS` match real image hosts.

- [`apps/api/src/ielts-writing-framework/ielts-writing-structure-validator.ts`](apps/api/src/ielts-writing-framework/ielts-writing-structure-validator.ts) + rewrite repair loop  
  Stricter structure (sentence counts, word floors) increases rewrite failure rate after 1 repair → 500 + quota kept (`providerStarted: true`). Monitor rewrite error rate post-ship.

- [`apps/web/src/app/components/admin-usage-dashboard.tsx:17-24`](apps/web/src/app/components/admin-usage-dashboard.tsx)  
  Local TZ day bounds vs Mongo `$dateToString` UTC — bucket edge skew; acceptable for beta VN ops.

---

## Pass 1 CRITICAL checklist (verified)

| Check | Result |
|-------|--------|
| Admin endpoints authz | Pass — class-level `AuthGuard`+`AdminGuard` on `admin.controller` + `ai-usage-stats.controller` |
| Allowlist fail-closed | Pass — empty/missing → empty Set → 403 |
| No client-side allowlist secret | Pass — `/admin/me` returns `{ ok: true }` only |
| Mongo operator injection on model | Pass — string-only coerce |
| Feedback XSS | Pass — plain text render |
| SSRF visual fetch | Pass — HTTPS + host allowlist + private IP block + redirect revalidation |
| Sample essay paid path off request | Pass — public GET cache-only |
| Secrets in client bundle | Pass — no `ADMIN_USER_IDS` in web |
| **Rewrite public contract / cache integrity** | **FAIL — see Critical** |

## Pass 2 notes

- Admin env load fix (`app.module` dual env paths) correct for monorepo local; prod still relies on process env (Compose) — OK.
- Deploy workflow orders: capture rollback image → framework apply/activate → API up → sample smoke → vocab smoke; framework rollback before binary — contract validated by `scripts/validate-api-deploy-workflow.mjs`.
- Eval/gate soft-waivers are offline tooling; do not affect runtime ship surface.

## Positive (risk calibration only)

- Closing pre-existing any-authenticated `/admin/usage-stats` hole is a security improvement.
- Sample essay generation no longer mutates Mongo on student GET.
- Rewrite CAS + inFlight reduce duplicate provider spend under concurrency (when cache is valid).

## Recommended actions (priority)

1. **Block merge/ship until Critical collocation/cache contract fixed + regression test green.**
2. Before first prod dispatch: dry-run `prewarm-sample-essay-framework` against prod Mongo; fix image hosts / set `ADMIN_USER_IDS` on VPS env; restart API after allowlist set.
3. Optionally add controller guard metadata tests (informational I3).

## Metrics

| Metric | Value |
|--------|--------|
| Type coverage | Not measured; `pnpm run check` GREEN per tester report |
| Test coverage | Unit suite 390 pass (tester); **gap** on partial-collocation cache path |
| Linting issues | Not re-run here; ship gate reported GREEN |
| Critical blockers | **1** |

## Unresolved questions

1. Product intent for collocations: keep hard 10, or officially allow 5–10 under framework? (drives fix option A vs B)
2. Prod published question count + image host distribution — needed to size first prewarm wall-clock vs 15m deploy timeout (ops, not code fix).

---

**Ship recommendation:** **NO-GO** until Critical rewrite collocation/cache contract is fixed and re-verified.
