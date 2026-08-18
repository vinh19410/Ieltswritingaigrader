# Pre-Landing Review — official ship develop → main (v0.0.48)

Date: 2026-08-18  
Role: code-reviewer (Staff, production-readiness)  
Branch: `develop` @ `c86053f` vs `origin/main`  
Mode: two-pass checklist (`base` + `web-app` + `api`). Read-only. No product edits.

Window already reviewed as beta PRs #215, #217, #219, #221, #223. This pass is combined production landing risk only. Settled beta style nits not re-opened.

## Pre-Landing Review: 0 issues (0 critical, 0 informational)

**CRITICAL** (blocking): none.

**Issues** (non-blocking): none.

---

## Scope

- Files: 78 product/docs files in `origin/main...HEAD` for `apps/api`, `apps/web`, `packages/contracts`, `docs/deployment-guide.md`, `docs/system-architecture.md`, `docs/project-changelog.md`, `README.md`, `package.json`
- LOC: +6820 / −917 (includes tests)
- Focus: official promote of admin learning-content write path + generate/regenerate + linked G→C→E + model isolation + submission counts
- Ignored unless contradicting code: `plans/`, journals, research reports

Themes in this window:

| Issue | Beta PR | Landing surface |
| --- | --- | --- |
| #214 | #215 | list `submissionCount` + `essays.questionId` index + submit-time id canonicalize |
| #216 | #217 | `/admin/questions/$questionId` + GET/PATCH learning surfaces (0 AI) |
| #196 | #219 | `POST .../generate-*` draft generate, archived 409, essay deps 409, `?force=true` |
| #220 | #221 | one section button, sequential force G→C→E, in-flight mutex, resume-from-fail |
| #222 | #223 | `LEARNING_CONTENT_*` isolated from `OPENAI_MODEL` |

Root version `0.0.48`. Workspace packages `@writebuddy/api` / `@writebuddy/web` remain `0.0.41` (pre-existing monorepo pattern; tester already noted).

## Scout (before Pass 1)

Changed dependents / data flow:

- Admin controller class still `@UseGuards(AuthGuard, AdminGuard)`. Guard-wiring test lists every new handler (`getById`, three GET surfaces, three PATCH surfaces, three generate POSTs). No handler-level guard override.
- `AdminModule` imports `WritingQuestionsModule` so generate POSTs share the same generator singletons (in-flight Maps). GET/PATCH stay on `AdminQuestionLearningContentService` (Mongo only; no OpenAI import).
- Public `GET /writing-questions/:id/{writing-guide,collocations,sample-essay}` still calls get-or-generate **without** `allowUnpublished`. Status filter remains `published`.
- Admin web edit page is under `/admin` → `AdminGate` (`GET /admin/me`) + `AuthTokenProvider`. Surface queries use admin verb routes only; 404 maps to empty state (`resolveAdminSurfaceData`).
- Linked regenerate is web orchestration only: three existing POSTs with `?force=true`. No new API mega-endpoint.
- `generateOnDemand` still pulls G+C internally but **strips `force`**. After a successful linked G+C, E should cache-hit those deps.
- Cache stamps unchanged vs main: `GUIDE_SCHEMA_VERSION=2026-08-16-v1`, `COLLOCATION_PROMPT_VERSION=2026-08-15-v1`, `IELTS_WRITING_FRAMEWORK_VERSION=2026-08-16-v1`. Existing current caches stay hits.
- `forceMount` on learning tabs is the only `forceMount` in `apps/web`. Shared `TabsContent` hides inactive panes via `data-[state=inactive]:hidden`.
- No new `dangerouslySetInnerHTML` on admin/learning surfaces. Guide preview is React text nodes.

Verified non-issues (not findings):

- `LEARNING_CONTENT_MODEL` does **not** fall back to `OPENAI_MODEL` (`learning-content-openai-runtime.ts:37`).
- Official `api.deepseek.com` refuses `OPENAI_API_KEY` (`:41-43`).
- Grading / rewrite / file-extract / onboarding still resolve `OPENAI_MODEL` / `OPENAI_MODEL_TASK1`.
- `runValidatedWritingGeneration` is initial + one repair (bounded).
- Generate throttle `@Throttle({ default: { limit: 2, ttl: 60000 } })` sits on a global `ThrottlerGuard` (`app.module.ts:41-46,72-75`).
- Metadata `PATCH :id` schema cannot write cache fields; surfaces have dedicated verb routes + `.strict()` bodies.
- `hasSampleEssay` is framework-current only (`resolveCurrentSampleEssayEntry`), not legacy. Safer than a warm-legacy badge.
- Linked runner in-flight Set + test `rejects a second in-flight run` (H1 from #221 review is in the landed code).
- Confirm click swallows rejection (`void Promise.resolve(onConfirm()).catch(...)`).
- `submissionCount` is one `$in` aggregate (max 50 ids) plus sparse `{ questionId: 1 }` index. Grading now stores canonical lowercase hex.

## Spec / combined-landing checks

| Risk area | Verdict | Evidence |
| --- | --- | --- |
| Auth on new admin routes | PASS | class guards + `HANDLER_NAMES` test |
| GET/PATCH zero AI | PASS | learning-content service constructor is `Db` only; no `getOrGenerate*` |
| Archived generate 409 | PASS | `assertGeneratable` + generate test never calls generator |
| Essay generate without current G+C | PASS | `assertEssayDependenciesCurrent` → 409; 404/stale collapsed to same 409 |
| Force spend | PASS | `force === 'true'` only; cache hit without force; force waits in-flight then `$unset` + CAS write |
| Linked partial fail / double-pay | PASS | stop on first throw; resume skips prior 200s; module in-flight mutex; E deps unforced |
| Model isolation | PASS | three generators use `resolveLearningContentRuntime`; grading client/model unchanged |
| Public draft leak | PASS | public filters `status: 'published'`; `allowUnpublished` only on admin generate |
| Deploy env | PASS (ops, not code) | default Flash is documented; pin-luna-before-image is in `docs/deployment-guide.md` |
| XSS / injection | PASS | no raw HTML; generate prompts wrap untrusted prompt via `serializeUntrustedWritingData`; PATCH zod + parsers |

Stage 1 (requested ship behavior present): **PASS**.

## Pass 1 — CRITICAL

Checked against `checklists/base.md`, `web-app.md`, `api.md`.

| Category | Result |
| --- | --- |
| Injection / HTML | No SQL string interp. No `innerHTML` on new surfaces. ObjectId validated before query. |
| Race / CAS | Guide/collocation force write requires `$exists: false` after unset. Essay persist `$or` absent-or-same hash+generatedAt. Non-force public persist can still overwrite a concurrent admin PATCH of a **stale** cache — pre-existing public lazy-write; admin current caches are `isFreshGuide` hits so public will not clobber them. |
| Authz / IDOR | New routes inherit Auth+Admin. `ADMIN_USER_IDS` fail-closed. Web gate is UX only; API is the boundary. |
| Secrets | No learning keys in web/`VITE_*`. Official DeepSeek cannot receive grading key. Error logs use `error.message`, not env. |
| Unbounded paid AI | 2 attempts/generation. Throttle 2/60s per generate route. Linked pipeline is 3 sequential POSTs, not a server loop. Essay POST cannot start a 3-surface mega-call (409 if deps missing). |
| Privilege / data loss | PATCH cannot seed a missing cache. Force `$unset` then fail leaves a hole on published questions — accepted force contract, UI warns; not a bypass. |
| Env/deploy break | Unset `LEARNING_CONTENT_MODEL` does **not** crash boot; cache hits keep serving. Grading unchanged. Operator pin is already in the deploy diff. |

No critical finding survived suppression check (already addressed in diff / accepted beta contract / not a real failure mode).

## Pass 2 — INFORMATIONAL

Reviewed: dead code, magic numbers, test gaps, style, array limits, IP throttle, 503-vs-404 on essay generate `Error('Question not found')`, collocation `logUsage(true)` before JSON parse, in-memory resume map lost on reload.

All either pre-existing, documented as intentional, already called out on the beta PRs, or too weak to ship-block or PR-body. Not re-listed.

## Edge cases scouted

- Two tabs / remount during 45–180s linked run: runner `inFlightQuestionIds` throws; covered by test.
- Published G succeeds, C fails: UI warning; public essay hash may stale and lazy-regen mid-pipeline — documented `LINKED_REGENERATE_PUBLISHED_WARNING`, not a new defect.
- Reload after mid-fail: starts from G (intentional; comment on runner).
- `generateOnDemand` + missing collocations: essay continues without collocation anchor (pre-existing public path). Admin E POST never reaches that if C is not current.
- Task 1 on official DeepSeek: `image_url` flattened to text. Documented host adapter. First Flash cutover is an ops smoke, not a code hole.
- Two API replicas: in-flight Maps are process-local. Deploy guide already forbids replica scale for other reasons.
- `GET :id` vs `GET crawl-status`: declaration order + test.

## Residual (not findings)

1. Before the first `0.0.48` API image: set `LEARNING_CONTENT_MODEL=gpt-5.6-luna` on the VPS if `/v1/models` has not confirmed `deepseek-v4-flash`. Unset jumps to the code default Flash. Rollback is **SET** luna, not unset. Already in `docs/deployment-guide.md`.
2. Official `api.deepseek.com` also needs `LEARNING_CONTENT_API_KEY` or the API **will not boot** (constructor throw). Example env keeps BASE_URL commented.
3. Tester official gate (same HEAD): `pnpm test` 1330/1330, `pnpm run typecheck` 5/5. E2E not in this ship brief. `test:ci` (includes deploy-workflow + check) not re-run here.
4. Close on this PR when opened: #214 #196 #220 #222. #216 already closed.

## Plan / issue completion (do not mutate plan files)

| Item | Code status | Note |
| --- | --- | --- |
| #214 submission count | complete | list aggregate + index + canonicalize |
| #216 edit page + 0-AI GET/PATCH | complete (already closed) | landed in this window |
| #196 admin generate surfaces | complete | 409 archived / deps; force query; throttle |
| #220 linked 3-tab regenerate | complete | runner + mutex + resume |
| #222 learning model isolation | complete | runtime + adapter + pricing + docs |

Docs impact of this review: **none** (no product/doc edits).

## Recommended actions

1. Promote `develop` → `main` from a code-risk standpoint.
2. Ops: pin luna (or confirm Flash on the gateway) **before** the auto-deploy image starts. Then smoke one published T1+T2 generate and one grading call (`ai_usage_log.model`).
3. Do not unset `LEARNING_CONTENT_MODEL` to roll back.

## Metrics

- Type coverage: not measured this pass. Tester typecheck: 0 errors.
- Test coverage: not measured this pass. Tester: 1330/1330 pass @ `c86053f`.
- Linting issues: not run (`pnpm run check` outside this brief).

## Unresolved questions

- None that block landing. Confirm with ops that VPS `.env` will have `LEARNING_CONTENT_MODEL` set before this image is pulled (procedure already written; not a code defect).
