# Codebase Summary

Last updated: 2026-10-05

## Snapshot

2026-10-01 official release **v0.0.60**: Discord new-user notification (issue #262 / PR #263), legacy VPS API only — new public `POST /clerk-webhook` (`apps/api/src/notification/clerk-webhook.controller.ts`, registered in `NotificationModule`) verifies the Clerk Svix signature fail-closed (`verifyWebhook` with explicit `CLERK_WEBHOOK_SECRET`; `rawBody: true` in `main.ts`) and, for `user.created` only, best-effort sends a sanitized `[NEW USER]` message via `NotificationService.sendDiscordMessage` to `DISCORD_WEBHOOK_URL` (same channel as deploy notifications; `discord-config.ts`). `created_at` is epoch ms (`formatClerkTimestamp`); Discord failure logs carry status/error name only. No contracts or DB change. Workspace version `0.0.60`.

2026-08-30 official release **v0.0.59**: web-only graded-essay annotations empty-state fix (issue #257 / PR #260) — `AnnotatedEssaySection` (`grading-results-feedback-sections.tsx`) renders the neutral i18n message `grading.noErrorAnnotations` (vi + en) when the API ships zero inline error annotations instead of the `noMatchedAnnotations` warning banner; the legacy warning branch (annotations exist but none match the content) is preserved; no API contract, matching-logic, or schema change. Workspace version `0.0.59`.

2026-08-29 official release **v0.0.58**: Task 1 body-paragraph comment data grounding (issue #251 / PR #253 — `paragraphFeedbackGuidance` Task 1 branch requires body1/body2 comments to anchor to actual essay figures, ~60-word cap, map/process carve-out, qualitative overview, never-invent-numbers across the entry; Task 2 gating unchanged) and Task 2 sample-essay 503 fix + observability (issue #252 / PR #254 — generation-mode Task 2 word ceiling 340 (coaching keeps 300), issues serialize measured deviation via `formatWritingStructureIssue`, repair instruction quotes the overshoot, controller logs the full `error.cause` chain via `logSurfaceFailure`; failure-mode runbook in `docs/deployment-guide.md`). Workspace version `0.0.58`.

2026-08-18 official release **v0.0.50**: writing-guide English leak (`checkGuideTeacherLanguage` generate/PATCH only; student chrome labels VI; no `GUIDE_SCHEMA_VERSION` bump — issue #225 / PR #227); Task 1 visual inventory (`writing_questions.visualInventory`, luna via `OPENAI_MODEL_TASK1`, Flash G/C/E from inventory text, fail-closed missing image — issue #228 / PR #229); Task 2 sample templates + cohesion (`selectTask2SampleTemplate`, `IELTS_WRITING_FRAMEWORK_VERSION` = `2026-08-18-v1` lazy miss, no fleet prewarm — issue #226 / PR #230). Workspace version `0.0.50`.

2026-08-18 official release **v0.0.48**: admin QC + learning-content model isolation — list `submissionCount` (issue #214 / PR #215); dedicated `/admin/questions/$questionId` + zero-AI GET/PATCH learning surfaces (issue #216 / PR #217); draft generate/review via `POST /admin/questions/:id/generate-*` (issue #196 / PR #219); linked G→C→E force-regenerate (issue #220 / PR #221); learning surfaces resolve `LEARNING_CONTENT_MODEL` (code default `deepseek-v4-flash`) isolated from `OPENAI_MODEL` (issue #222 / PR #223). Pin luna on the VPS before this image if `/v1/models` is not confirmed. Workspace version `0.0.48`.

2026-08-16 official release **v0.0.46**: Task 1 overview goes qualitative (issue #209 / PR #211) — generated Task 1 overviews are 2–3 sentences naming main features with no specific figures (new fail-closed lint `apps/api/src/ielts-writing-framework/ielts-writing-overview-figure-lint.ts` + structure-validator rule `overview_specific_figures`; sample/guide/rewrite/grading prompts synced, Task 2 unchanged, grading does not deduct TA just because a learner's overview keeps figures). Public Task 1 sample GET serves a fallback only when its own overview is figure-clean, else 503 (Task 2 keeps the legacy fallback); `GUIDE_SCHEMA_VERSION` and `IELTS_WRITING_FRAMEWORK_VERSION` = `2026-08-16-v1`; web overview teaching placeholder (en/vi) matches. Workspace version `0.0.46`.

2026-08-16 official release **v0.0.45**: writing-guide panel labels wrap on iPad narrow 3-column panes (issue #207 / PR #208) — guide-pane label/hint pairs stack below a 272px pane width via the named container query `@container/guide` (wrapper in `writing-guide-panel.tsx`, `LabeledHint` in `writing-guide-section-primitives.tsx`) and row out above it; desktop rows and the layout contract unchanged. Workspace version `0.0.45`.

2026-08-16 official release **v0.0.44**: iPad collocation right frame (issue #204 / beta PR #205) — official-question submit uses the three-column guide | editor | collocations layout from `lg` 1024 instead of `xl` 1280 via `getEssaySubmissionLayout` (`apps/web/src/app/components/essay-submission/essay-submission-layout.ts`); custom questions still hide collocations; DeviceGuard and the Full Test exam pane are unchanged; `isXl` / `min-width: 1280px` are gone from `EssaySubmission.tsx`. Learning-content prewarm run reports now live under `plans/reports/`. Workspace version `0.0.44`.

2026-08-16 official release **v0.0.43**: Task 1 guide teacher framework (issue #200) — 4 scaffold sections per visual family (`t1-introduction` / `t1-overview` / `t1-body` ×2 + `visualType` enum, `GUIDE_SCHEMA_VERSION` `2026-08-15-v2`), collocation version-keyed cache with serve-stale (`COLLOCATION_PROMPT_VERSION`), sample-essay anchor sync (Task 1 introduction exactly 1 sentence), web Task 1 scaffold renderers + read-only sample collocation highlight, and the local-only `prewarm:learning-content` CLI (guide → collocations → sample essay; reports to `plans/reports/`; refuses `NODE_ENV=production`; aborts after 10 consecutive provider errors). Workspace version `0.0.43`.

2026-08-15 workspace version **v0.0.41**. Grading calibration line: v0.0.35 shows all error severities on low-band essays (issue #118 removed the band filter); v0.0.34 raised inline error target to ~10 with an anti-fabrication guard (issue #115); Task 1 marking aligned with teacher feedback and `gpt-5.6-luna` recorded live for Task 1 via `OPENAI_MODEL_TASK1` (issue #110). The repo now has three apps — `apps/web`, `apps/api`, and `apps/blog` (Astro MDX SEO blog, deployed to Cloudflare Pages via `pnpm run deploy:blog`; `apps/web` deploys the same way via `deploy:web`). A live paid subscription flow exists: Sepay VietQR checkout (`POST /payment/orders`, `GET /payment/orders/:id`, `POST /payment/orders/:id/cancel`, `SSE /payment/orders/:id/stream`, `POST /payment/webhook/sepay`), subscription tiers with auto-renew (`SubscriptionService`), cron lifecycle (`apps/api/src/scheduler/*`), and quota tiers (`apps/api/src/quota/`). Additional live modules not in the older sections below: `onboarding/` (status/complete/skip/entry-test), `leaderboard/`, `user-settings/`, `notification/`, `tracking/`. Web checkout UI: `apps/web/src/routes/_fullscreen/checkout.tsx` + `checkout-qr-display.tsx` / `checkout-countdown-timer.tsx` / `checkout-success-view.tsx`.

2026-07-28 official release **v0.0.33**: slim API deploy (health/version only); migration and sample prewarm operator-owned. Prior **v0.0.32** removed Redis from API runtime — payment SSE fan-out and leaderboard TTL cache are process-local (`PaymentEventService`, `LeaderboardCacheService`); no `ioredis` / `REDIS_URL`; compose templates are API + MongoDB only. Successful `main` publish auto-deploys the SHA when `PRODUCTION_MONGODB_DB_NAME` is set. Workspace version `0.0.33`.

2026-07-27 official release **v0.0.31**: Task 1 severity taxonomy, grading auto-email (PDF removed; requires `WEB_APP_ORIGIN`), admin users list/detail, teacher framing / rewrite polish. Workspace version `0.0.31`.

2026-07-27 Task 1 error severity taxonomy (issue #95): Task 1 grading tags each error example with optional `severity` (`critical`/`major`/`minor`/`low`) and `errorType` from a fixed taxonomy (`apps/api/src/ielts-writing-framework/task1-error-taxonomy.ts`). Server derives criterion from `errorType` and dedupes by span keeping the highest severity; every severity is kept at every band (issue #118 removed the band filter, so band ≤6.0 essays also show minor/low notes — volume is bounded by the prompt). Fresh AI output is enforced for critical/major rewrite + instructor guidance via standalone validator (not the stored-result schema). Runtime: `OPENAI_MODEL_TASK1` env hook, 120s timeout, app-level validation retry. Web sorts criterion-tab errors by severity and shows C/M/m badges for non-low severities; legacy results without severity render neutrally. Reference: [task1-error-taxonomy](./task1-error-taxonomy.md).

2026-07-26 grading report auto-email + PDF removal (issue #93): the whole grading-PDF surface is gone —
client export/print components and their deps (`html2canvas-pro`, `jspdf`, `@react-pdf/renderer`), the
server PDF module (`apps/api/src/grading/pdf/*` except the retained `full-test-session.service.ts`),
`grading-pdf-config.ts`, the `grading-pdf*`/`grading-email` contracts, and the `POST /grading/email-pdf|
email-report|pdf/ensure` endpoints. Replacement: `GradingEmailService.autoSendAfterGrade` runs
fire-and-forget from `GradingController` after each grade and emails a report whose CTA deep-links to
`{WEB_APP_ORIGIN}/submissions/{submissionId}` (no attachment). It is idempotent, daily-capped, verified-
email-gated, and soft-failing. `user_settings.emailGradingPdf` now defaults to `true` (stored `false`
preserved); `emailGradingPdfPromptSeen` and the auto-email prompt UI are removed. Shared band math
(`fullTestOverallBand`, `roundToNearestHalf`) moved to `packages/contracts/src/full-test-band.ts`. Operator
cleanup: `apps/api/src/scripts/purge-grading-pdf-artifacts.ts` (dry-run default). Requires `WEB_APP_ORIGIN`.

2026-07-24 official release **v0.0.30**: Admin `/admin` navigation refactored from header tabs to a dedicated left sidebar (issue #76 / PR #77); `admin-nav.ts` owns the `AdminNavItem` type and `isAdminNavItemActive` helper; `admin-sidebar-menu.tsx` consumes it — student navigation unchanged. API phonetic prompt hardening: both `vocabulary-prompt-builder.ts` and `grading-rewrite-prompt-builder.ts` now require IPA phonetic symbols (schwa ə, stress marks ˈ ˌ, length ː, British preference) and explicitly forbid English respelling such as `/thuh/` or `/kuhm-PEHRZ/`; rewrite builder adds the multi-word phrase phonetic rule. Auth gating, schemas, and API contracts unchanged. Workspace version is `0.0.30`. Validation: 393/393 unit tests, typecheck 4/4 green; pre-landing review 0 critical / 4 informational.

2026-07-24 patch **v0.0.29**: word-count warning is under-minimum only (issue #71 / PR #74). New grading no longer attaches an over-length warning; web banner and PDF export hide legacy stored `over` status while the contracts union still accepts historical payloads. Validation: 391/391 tests, typecheck green.

2026-07-23 official release **v0.0.28**: Admin Ops Console + IELTS writing framework + rewrite collocation hard-gate. Workspace version is `0.0.28` (root `package.json`). Validation recorded in [project-changelog](./project-changelog.md): 390/390 unit tests, deploy-workflow validator, build/typecheck 8/8.

- **Admin Ops Console:** fail-closed user-id allowlists (Better Auth ids on `apps/api-worker`, Clerk ids on the legacy `apps/api`) via `ADMIN_USER_IDS` (full console) + `CONTENT_EDITOR_USER_IDS` (content-editor: `/admin/questions*` only) resolved on the Worker by `requireAdminRoles` (`apps/api-worker/src/middleware/admin-auth.ts`) and on the legacy API by the role-aware `AdminGuard` after `AuthGuard` (`@RequireAdminRoles` metadata, default `['admin']`; a user in both lists is `admin`); web shell at `/admin` gated by `GET /admin/me` which now returns `role` — `AdminGate` redirects content editors to `/admin/questions` outside their section (UX-only; the API guard is the boundary). Student nav stays free of admin links. Owners: `apps/api/src/auth/admin.guard.ts`, `apps/api/src/admin/`, `apps/api/src/ai-usage-log/ai-usage-stats.controller.ts`, `apps/web/src/routes/admin*`, `apps/web/src/app/admin-shell.tsx`, `apps/web/src/app/components/admin-gate.tsx`. Enable path: operator env (see [deployment-guide](./deployment-guide.md)). 2026-10-05 (release v0.0.62): role scoping added.
- **IELTS writing framework:** canonical Task 1/2 generation rules and structural validation cover lazy sample generation, optional prewarm, and fresh rewrites; grading feedback uses matching coaching without replacing official descriptors. Public sample GETs lazily generate on first access when the compiled framework version's entry is missing or source-hash-stale (deduped, anchored to cached guide + collocations; legacy fallback, else 503); entries are keyed by framework version with no activation pointer. Standard Task 1 rewrites attach published visuals only when saved task/type/prompt/URL/content digest still matches. Eval harness dispatches grading/rewrite/sample surfaces with semantic regression gates. Owners: `apps/api/src/ielts-writing-framework/`, sample generation/prewarm in `apps/api/src/writing-questions/sample-essay-framework.service.ts` + `apps/api/src/commands/prewarm-sample-essay-framework.command.ts`.
- **Rewrite collocation hard-gate:** framework generation persists only when exactly 10 essay-matched collocations pass alignment; partial lists are rejected so cache cannot permanently miss and re-bill. Verified at `grading-generated-rewrite-response.ts`, `grading-rewrite-cache.ts`, `submission-rewrite-cache.ts`, and `packages/contracts/src/improved-essay-collocation-alignment.ts`.

2026-07-23 release candidate **v0.0.26** (historical): Issue #63 standardized pronunciation on the canonical `phonetic` field, one-time vocabulary cache migration, advisory disclaimer wording, and publish-on-`main` without auto-restart (manual SHA deploy with migration preflight).

2026-07-22 (superseded by 2026-07-26): historical client-only grading PDF export. No longer current — see the 2026-07-26 entry.

2026-07-21 grading feedback framework update: Task 1 chart guidance (time-point trend vs comparison language) and Task 2 concrete-example rules enrich the grading prompt; improved-essay rewrites inject a Task 2 body framework (`topic sentence → idea → example → effect`) with controlled expansion only.

2026-07-21 release update: normal grading now returns deterministic task-specific word-count warnings and an optional validated 5–7-item strengths summary. Full Test Overall uses the official Task 1 + double-weighted Task 2 formula; empty or whitespace-only tasks return `no_response` at band 0 without AI grading or essay persistence.

2026-07-21 Full Test proctoring update: starting the exam requests fullscreen, and the browser monitors visibility, focus, fullscreen exit, reload, and unclean leave signals. The first two compliance violations show return-to-exam warnings; the third force-submits current Task 1/Task 2 drafts. Live drafts and violation count are browser-persisted, and monitoring re-arms after a failed forced submission.

2026-07-21 grading UX update: custom grading uses a shared full-viewport pending overlay plus a synchronous double-submit guard. Improved-essay generation does not auto-retry and exposes at most one manual retry before a terminal error state.

2026-07-20 sharing update: authenticated owners can enable or disable an opaque shared-submission link from result/detail views. The shared route exposes live grading data and top-level named/anonymous comments without owner/internal submission identifiers; owners can read their shared page but cannot comment on their own submission.

2026-07-13 scoring contract update: newly generated original and upgraded criterion scores are integers `4..9`; backend code derives overall scores to nearest `0.5`; legacy half-band criterion rows remain replayable. The 30-case private eval regressed versus the prior accepted-by-exception calibration, so this change is not production-release approval without teacher/product review.

2026-07-13 improved-essay structure update: fresh rewrite generation now validates an internal four-item task-specific paragraph array, joins it into the existing `fullEssayRewrite` string, and rejects empty, misordered, headed, or nested-blank-line content before persistence. Cached rewrites replay only when they split into exactly four non-empty paragraphs, and the web renders those paragraphs as four separate `<p>` elements without role headings.

This repo is a pnpm/Turborepo workspace for an IELTS Writing AI Grader prototype. The live product is a Vite/React web app with TanStack Router for URL-backed sections, TanStack Query for server state, Zustand for writing-flow state, and Better Auth sessions (Bearer token) issued by `apps/api-worker` (Hono + Cloudflare D1). The Worker is the replacement API and does not serve production yet. The API that still serves production is `apps/api`, a NestJS service with Clerk auth and MongoDB-backed published writing questions, writing guides, collocation suggestions, sample essays, email lead capture, quota-guarded grading paths for both normal essays and Full Test mode, auth-scoped progress/quota records, an auto-lazy improved essay rewrite endpoint with collocation extraction, and an offline grading eval harness for model/prompt comparison before production grading changes. The latest timeout-60 calibrated `gpt-4o-mini` plan is complete by user exception plus IELTS teacher approval assumption despite failed score/quote gates; it is not a clean automated gate pass. Full Test is now random-only: the setup fetches Task 1 and Task 2 independently, falls back to local questions if either request fails or returns empty, and keeps the browser-persisted pair, timer, display-safe results, partial Task 2 error state, and post-grading essay content for annotated result rendering. The Full Test session itself is now an exam-like split UI instead of the structured `EssaySubmission` editor: read-only prompt panel on the left, optional Task 1 image preview, full-height textarea on the right, live word count, responsive resizable split, Task 1/Task 2 switcher, and Submit All action. Standalone submit routes now use a task-based countdown in the submit editor: Task 1 starts at 20:00, Task 2 starts at 40:00, the final 5 minutes switch to destructive warning state, and time-up opens a submit-or-continue dialog. The submit page background-prefetches eligible sample essays so warm-cache toggles render instantly, while cold misses still use the existing fetch-and-error fallback. Custom grading now runs directly from `/questions?tab=custom`: the tab uses one essay textarea with total word count plus a single image/PDF/DOCX upload, and typed submissions still use `POST /grading` while file submissions use `POST /grading/from-file` after server-side extraction. The grading prompt no longer requests `vocabularyEnhancements`; per-criterion `subCriteria` score maps and top-level `paragraphFeedback` remain supported for replay in saved submission detail. New grades no longer produce vocabulary sections in the result UI, and paragraph feedback is hidden from display. The rewrite section now auto-loads when `submissionId` exists, returning a full essay rewrite and exactly 10 improved collocation phrases highlighted inline in `GradingResults` (hard-gated on generate/cache). The legacy `/submit/custom` route still exists for backward compatibility, and `/submit/$questionId` can initialize revision editing from unsectioned extracted content. The web app falls back to local question/guide/collocation UI when requests fail. Importer drafts stay hidden from public question reads. Email leads are captured via inline form on the landing page and can be reused in quota-blocked context. The API is now compose-managed on VPS `116.118.9.81` under `/opt/writebuddy`, with a loopback-only bind to `127.0.0.1:9001` and Caddy ingress on `api.writebuddy.io.vn`; the old manual container is still available for rollback until the cleanup window closes. Durable submission history and API-backed progress tracking are live; a live Sepay VietQR subscription/payment flow is in place. Web and blog are hosted on Cloudflare; how web reaches production is described under Important Build Facts. Raw file persistence, the full learning-history timeline, and durable Full Test history are still incomplete.

2026-07-08 grading UX update: product route groups (`/_app`, `/_fullscreen`) now block phone-sized coarse-pointer devices and ask portrait tablets to rotate, while public landing/auth/legal/onboarding routes remain reachable. Grading results now dedupe aligned inline error spans across categories/criteria, request complete contextual sentence corrections, keep criterion-colored controlled tabs, select the matching tab from essay highlights and inline error list clicks, and use the `lg` split breakpoint for tablet landscape. The rewrite endpoint is tier-aware quota guarded and returns/replays `upgradedBands`, a derived `upgradedOverallBand`, and `wordCount`; stale cached overall values are recalculated from the four upgraded bands.

2026-07-13 revision-flow update: normal grading results again show **Viết lại** beside **Nộp bài khác**. Published/fallback revisions reopen `/submit/:questionId?revise=true`; custom revisions reopen `/questions?tab=custom&revise=true` and hydrate prior task/type/prompt, optional Task 1 image, and essay text only when revision search is active. File revisions use server-extracted text; raw uploads remain component-local and are not restored. Full Test and saved-submission result actions remain unchanged.

## Repo Shape

| Path | Role |
| --- | --- |
| `package.json` | Workspace root, pnpm package manager pin, and Turbo scripts |
| `pnpm-workspace.yaml` | Canonical pnpm workspace globs |
| `pnpm-lock.yaml` | Canonical pnpm lockfile |
| `turbo.json` | Build, dev, and typecheck task graph |
| `.dockerignore` | Docker build context exclusions for dependencies, output, docs, plans, and env files |
| `.github/workflows/ci.yml` | Tests, build, typecheck and release guards for pull requests and Staging |
| `.github/workflows/deploy-staging.yml` | Releases `develop` to Staging and tags the version |
| `.github/workflows/deploy-production.yml` | Releases an approved version tag to production |
| `.github/workflows/deploy-api.yml` | Manual redeploy of an existing legacy API image to the VPS |
| `deploy/vps-docker-compose.yml` | VPS compose template for API and MongoDB with loopback-only API bind |
| `tsconfig.base.json` | Shared TypeScript defaults and workspace path aliases |
| `apps/blog/` | Astro MDX SEO blog (`src/content/posts`, RSS + sitemap), Cloudflare Pages target via `wrangler.toml` |
| `apps/api/src/payment/` | Sepay VietQR orders, order-status SSE stream, and webhook controllers |
| `apps/api/src/subscription/` | Subscription tier activation/cancel, transactions, auto-renew reconciliation |
| `apps/api/src/quota/` | Tier-based quota guard + `@QuotaCost` decorator over grading/rewrite paths |
| `apps/api/src/scheduler/` | Cron schedulers for subscription lifecycle and order expiry |
| `apps/api/src/onboarding/` | Onboarding status/complete/skip + entry-test endpoints |
| `apps/api/src/leaderboard/` `apps/api/src/user-settings/` `apps/api/src/tracking/` | Leaderboard read, user settings, and API-backed progress tracking |
| `apps/web/index.html` | Web app bootstrap shell |
| `apps/web/vite.config.ts` | Vite plugins, TanStack Router generation, `@` alias, fixed local dev port, and `figma:asset/*` resolver |
| `apps/web/src/main.tsx` | React mount point for the router provider |
| `apps/web/src/app/query-client.ts` | TanStack Query client defaults |
| `apps/web/src/app/server-state-query-options.ts` | Shared query option helpers for writing questions, writing guides, collocations, and sample essays |
| `apps/web/src/app/app-flow-store.ts` | Zustand store for selected question, displayable latest grading result, and persisted Full Test demo state |
| `apps/web/src/app/api-client.ts` | HTTP client for writing questions, writing guides, collocations, sample essays, grading, Full Test grading, shared submissions/comments, product feedback, and email-leads requests |
| `apps/api/src/shared-submissions/` | Owner share lifecycle + authenticated shared submission/comments APIs |
| `apps/api/src/feedback/` | Authenticated product-feedback `POST /feedback` + MongoDB persistence; admin list via `listForAdmin` + status triage via `setStatusForAdmin` |
| `apps/api/src/admin/` | Admin Ops `GET /admin/me`, `GET /admin/feedback`, `PATCH /admin/feedback/:id/status`, `GET /admin/users`, `GET /admin/users/:userId`, submissions list/detail behind `AuthGuard` + `AdminGuard` |
| `apps/api/src/admin/admin-writing-questions.controller.ts` + `admin-writing-questions.service.ts` + `admin-question-learning-content.service.ts` | Admin writing-question write path: list includes `submissionCount`; `GET\|PATCH /admin/questions/:id/{writing-guide,collocations,sample-essay}` are zero-AI; `POST /admin/questions/:id/generate-*` pays for draft/published caches (`?force=true` force-regenerate). Public `WritingQuestionsService` stays read-only |
| `apps/api/src/submissions/submission-query-helpers.ts` | Shared essay list/detail queries used by student `SubmissionsService` and admin user history |
| `apps/api/src/ai-usage-log/` | AI usage logging + admin `GET /admin/usage-stats` |
| `apps/api/src/auth/admin.guard.ts` | Role-aware fail-closed guard over `ADMIN_USER_IDS` + `CONTENT_EDITOR_USER_IDS` |
| `apps/api/src/auth/admin-user-ids.ts` | CSV parser for admin/content-editor user ids on the legacy API (Clerk ids) |
| `packages/contracts/src/shared-submission-contracts.ts` | Shared submission/share-comment Zod contracts and token helpers |
| `packages/contracts/src/feedback-contracts.ts` | Product-feedback request/response Zod contracts |
| `apps/web/src/app/components/global-feedback-button.tsx` | Góp ý button in the page chrome + feedback dialog (hidden during active Full Test) |
| `apps/web/src/app/admin-nav.ts` | `AdminNavItem` type and `isAdminNavItemActive` active-state helper for admin left sidebar |
| `apps/web/src/routes/admin.tsx` | Admin layout: `AdminGate` + `AdminShell` with dedicated left sidebar (`admin-sidebar-menu.tsx`), not student `AppSidebarMenu` |
| `apps/web/src/routes/admin/index.tsx` | Usage/cost dashboard |
| `apps/web/src/routes/admin/feedback.tsx` | Feedback inbox |
| `apps/web/src/routes/admin/users.tsx` | Admin users layout (`Outlet`) |
| `apps/web/src/routes/admin/users.index.tsx` | Admin users directory (search/sort + latest overall band) |
| `apps/web/src/routes/admin/users.$userId.index.tsx` | Admin user profile header + submission history (read-only) |
| `apps/web/src/routes/admin/users.$userId.submissions.$submissionId.tsx` | Admin read-only submission detail (no share/export/rewrite; renders `questionImageUrl` when present) |
| `apps/web/src/routes/admin/questions.tsx` + `apps/web/src/routes/admin/questions.$questionId.tsx` + `apps/web/src/app/components/admin-questions-*.tsx` | Admin writing-question list (`AdminQuestionImageThumbnail`, G/C/E badges + `submissionCount`) and dedicated edit page `/admin/questions/$questionId` (click-to-zoom preview + fallback link; create stays in the Dialog) |
| `apps/web/src/router.tsx` | TanStack Router instance and router type registration |
| `apps/web/src/routeTree.gen.ts` | Generated TanStack file route tree; do not hand-edit |
| `apps/web/src/routes/` | File-based section routes for Questions, Submit, Results, Progress, Drills, Plans, and fullscreen Full Test routes |
| `apps/web/src/app/App.tsx` | Thin app wrapper rendered by the root route |
| `apps/web/src/app/app-shell.tsx` | Sidebar shell host and transient essay flow state |
| `apps/web/src/app/components/app-sidebar-menu.tsx` | Top-level sidebar navigation for visible app sections |
| `apps/web/src/app/components/` | Feature views, question data, Full Test UI, mock data, and local UI primitives |
| `apps/web/src/styles/` | Tailwind v4 + theme CSS |
| `apps/api/src/main.ts` | NestJS bootstrap with CORS and the API server entry point |
| `apps/api/src/grading/` | Normal grading controller and service, grading persistence tests |
| `apps/api/src/grading-evals/` | Surface-discriminated grading/rewrite/sample eval CLI, private-safe fixtures, metric/gate/report helpers, and tests |
| `apps/api/src/ielts-writing-framework/` | Canonical Task 1/2 rules, structural validator, Task 1 overview figure lint, bounded repair orchestration, semantic source hashing, and multimodal source policy |
| `apps/api/src/writing-question-importer/` | Internal CLI modules for local writing-question JSON imports into MongoDB draft records |
| `packages/contracts/src/` | Shared Zod schemas and inferred request/response types |
| `.env.example` | Placeholder MongoDB env names; no real sensitive values |
| `default_shadcn_theme.css` | Reference theme snapshot from the Figma Make bundle |
| `guidelines/Guidelines.md` | Placeholder guidance file, not active product docs |
| `release-manifest.json` | Large generated metadata bundle, separate from app runtime |

## Runtime Entry Flow

1. Browser loads `apps/web/index.html`.
2. `apps/web/index.html` imports `apps/web/src/main.tsx`.
3. `apps/web/src/main.tsx` mounts the router provider.
4. `apps/web/src/router.tsx` creates a TanStack Router from the generated route tree.
5. The root route renders the sidebar shell and route outlet.
6. `/questions` loads published Task 1 and Task 2 prompts through React Query, then falls back to local question cards if the API is unavailable.
7. Selecting a question stores it in Zustand and navigates to `/submit`.
8. `/questions?tab=custom` activates the custom question tab, and the same tab now runs direct custom grading with task/type selection, prompt entry, one essay textarea with total word count, and a single image/PDF/DOCX upload. `/submit/custom` still renders the backward-compatible custom submit screen with read-only task/type badges plus a Back button that returns to `/questions?tab=custom`.
9. Direct empty `/submit/custom` visits redirect to `/questions?tab=custom` before any quota lookup.
10. `/questions?tab=full-test` opens the Full Test setup tab, fetches Task 1 and Task 2 randomly and independently, and persists the pair plus timer start before `/full-test`.
11. `/full-test` restores the persisted pair and live drafts, runs the exam-like split session UI with a shared 60-minute timer, and applies client-side fullscreen/focus/visibility proctoring before calling the Full Test grading endpoint.
12. Full Test grading persists display-safe task results and the Task 2 partial error message for the retry path; empty tasks use a `no_response` result and Overall keeps Task 2 double weighting.
13. Saved submission detail can replay optional sub-criteria and paragraph feedback from persisted grading results after refresh.
14. `/submit` uses a React Query mutation to POST grading input to the API and stores displayable grading fields in Zustand before navigating to `/results`. The standalone submit editor runs the task-based countdown and time-up dialog; Full Test still hides it.
15. The writing guide panel loads per-question guidance through React Query and falls back to generic Task 1 or Task 2 guidance when the API request fails.
16. Results, Drills, Plans, and the fullscreen Full Test results screen render static or locally generated demo content. The `/tracking` page (`ErrorTracking.tsx`) is API-backed through `GET /tracking/progress`. The error analysis tab shows exactly 4 IELTS criteria (Task Response, Coherence & Cohesion, Lexical Resource, Grammatical Range) with count, relative progress bar, trend indicator, and top error categories. Criterion counts derive from `errors[].examples[].criterion` in persisted grading results; legacy rows without `criterion` are skipped for criterion display without crashing. Band history and criteria band-progress charts remain in separate tabs.

## Core Feature Modules

| File | Purpose |
| --- | --- |
| `apps/web/src/app/components/question-selection.tsx` | Question-first prompt selection screen with API fallback cards and Full Test tab |
| `apps/web/src/app/components/custom-question-setup.tsx` | Direct custom checker with task/type selection, one textarea, one-file upload, and browser-only Task 1 prompt image reference/preview |
| `apps/web/src/app/components/custom-question-essay-upload.tsx` | One-file upload control with image/PDF/DOCX acceptance and 10 MB validation |
| `apps/web/src/app/components/writing-questions.ts` | Shared Task 1 and Task 2 question definitions plus fallback prompts |
| `apps/web/src/app/components/full-test-setup.tsx` | Random-only Full Test setup with independent Task 1 and Task 2 fetches plus local fallback questions |
| `apps/web/src/app/components/full-test-session.tsx` | Exam-like split fullscreen session with prompt panel, live persisted drafts, task switcher, proctor warnings, and forced submission flow |
| `apps/web/src/app/hooks/use-exam-proctor.ts` | Client-side focus/visibility/fullscreen/reload monitoring, warning count, teardown, and capped forced-submit orchestration |
| `apps/web/src/app/components/full-test-results.tsx` | Dual-result view with Task 2-weighted Overall, `no_response` display, and Task 2 retry path |
| `apps/web/src/app/components/product-device-guard.tsx` | Notice for phones and portrait tablets on the two writing routes; hides an already open page instead of unmounting it, so drafts and timers survive rotation |
| `apps/web/src/app/components/essay-submission/writing-timer.tsx` | Task-based standalone submit countdown with final-five-minute warning and time-up state |
| `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx` | Per-question writing guide panel with API and generic fallback states |
| `apps/web/src/app/components/essay-submission/collocation-suggestions-panel.tsx` | Per-question collocation panel with Vietnamese glosses, phrase-only copy, and generic fallback states |
| `apps/web/src/app/essay-view-mode.ts` | The learner's choice between one box per essay part and a single free box, kept in `localStorage` (`wb_essay_view_mode`), and the conversion between the two. A free essay is a single `EssaySection`, so counting, submitting and revising share one path |
| `apps/web/src/app/components/EssaySubmission.tsx` | Task selector, prompt input, essay textarea (by part or free), custom-question read-only task/type badges, model-answer mode with sample prefetch/cache-hit fill, standalone task-based countdown, time-up dialog, submit button, and grading mutation trigger for typed-text submissions |
| `apps/web/src/app/components/GradingResults.tsx` | Overall band, word-count warning, optional holistic strengths, criterion-colored controlled tabs, click-linked essay annotations, optional sub-criteria grid (paragraph feedback hidden from display), auto-loaded four-paragraph essay rewrite section with exactly 10 improved collocations and upgraded score summary, error examples, drill CTA (no PDF/export/email UI) |
| `apps/web/src/app/components/grading-result-print-report-sections.tsx` | Print-report section primitives (band bars, criteria cards, essay/errors blocks) |
| `apps/web/src/app/components/grading-highlighted-rewrite.tsx` | Splits a validated rewrite string and renders exactly four independently highlighted paragraph elements without headings |
| `apps/web/src/app/components/ErrorTracking.tsx` | Static Recharts dashboard for progress and error distribution |
| `apps/web/src/app/components/DrillExercises.tsx` | Local multiple-choice practice flow with score tracking |
| `apps/web/src/app/components/SubscriptionPlans.tsx` | Pricing/plan cards that route into the live Sepay VietQR checkout (`/_fullscreen/checkout`) |
| `apps/web/src/app/components/app-sidebar-menu.tsx` | Sidebar items for Questions, Full Test, Submissions, Tracking, and Plans, plus Learn (Beta) when `VITE_LEARN_ENABLED=true` and Leaderboard when `VITE_LEADERBOARD_ENABLED=true` |
| `apps/web/src/app/learn/` | The "Học viết" (Beta) course, hidden unless `VITE_LEARN_ENABLED=true` (`src/app/learn-flag.ts`). `content/` holds the lessons as data, `exercises/` one component per kind of step, `lesson-player.tsx` runs a lesson and keeps it in `localStorage` until it is saved, `draft-studio.tsx` is the graded task. Question ids must match `LEARN_LESSON_ITEMS` in `packages/contracts` (`test/learn-content.test.ts` checks this) |
| `apps/web/src/app/components/email-capture-inline.tsx` | Inline email form with `source` prop (`landing_page` \| `quota_blocked`) |
| `apps/web/src/app/hooks/use-email-capture.ts` | React hook for email capture mutations and state |

## API Importer Modules

| File | Purpose |
| --- | --- |
| `import-writing-questions-cli.ts` | CLI entrypoint with summary output and sanitized validation issue paths |
| `parse-import-writing-questions-args.ts` | Built-in Node args parsing for `--input`, `--apply`, `--source-name`, and `--collection` |
| `load-writing-question-import-config.ts` | MongoDB env/config loading with safe defaults |
| `parse-writing-question-import-file.ts` | Local JSON reader for arrays or `{ records: [...] }` |
| `normalize-writing-question-record.ts` | Task/type/title/prompt normalization and validation |
| `create-writing-question-content-hash.ts` | Deterministic SHA-256 hash for importer dedupe |
| `build-writing-question-document.ts` | Draft-only MongoDB document mapper |
| `writing-question-repository.ts` | MongoDB collection reads and unordered bulk upserts |
| `ensure-writing-question-indexes.ts` | Unique `contentHash` and `{ task, status }` indexes |
| `run-writing-question-import.ts` | Dry-run/apply orchestration |

## API Grading Eval Modules

| File | Purpose |
| --- | --- |
| `grading-eval-contracts.ts` | Private-safe eval case, target band, and runner output schemas |
| `load-grading-eval-cases.ts` | Local JSON fixture reader with duplicate id and schema validation |
| `parse-grading-eval-args.ts` | CLI args/env parser for eval runs |
| `run-grading-eval.ts` | Offline runner that reuses `buildGradingPrompt`, supports dry-run, and writes ignored JSONL output only for real runs |
| `call-grading-model.ts` | Isolated OpenAI Chat Completions call helper aligned with production JSON-mode grading |
| `write-grading-eval-output.ts` | JSONL output writer/reader for raw eval rows |
| `grading-eval-metrics.ts` | Score, reliability, evidence, latency, token, and cost aggregation |
| `write-grading-eval-report.ts` | Scrubbed Markdown/CSV/JSON report and human review template writer |
| `score-grading-eval.ts` | CLI scorer for stored JSONL output plus gold cases |

## API Email Leads Module

| File | Purpose |
| --- | --- |
| `apps/api/src/email-leads/email-leads.controller.ts` | Public POST /email-leads endpoint handler |
| `apps/api/src/email-leads/email-leads.service.ts` | MongoDB upsert logic with deduplication on email field |
| `apps/api/src/email-leads/email-leads.module.ts` | NestJS module definition for email-leads feature |
| `apps/api/src/email-leads/email-lead.schema.ts` | Mongoose schema with unique index on email |

## UI Stack

- React 18 on Vite 6 in `apps/web`.
- TanStack Router file-based routing for app section URLs.
- TanStack React Query for writing-question reads, writing-guide reads, collocation reads, sample-essay reads, and grading mutation lifecycle.
- Zustand for memory-only writing-flow state.
- Tailwind CSS v4 via `@tailwindcss/vite`.
- Radix UI primitives under `apps/web/src/app/components/ui/`.
- shadcn-style component wrappers.
- lucide-react icons.
- Recharts for charts.
- Grading reports are auto-emailed server-side (Cloudflare Email Service) with an in-app deep link; no client or server PDF generation.
- Motion, React Hook Form, MUI, and other UI packages are present in dependencies, but the current app scan shows the main demo does not rely on every package equally.

## Styling Stack

| File | Role |
| --- | --- |
| `apps/web/src/styles/index.css` | Import order for the styling pipeline |
| `apps/web/src/styles/fonts.css` | Empty placeholder in the current bundle |
| `apps/web/src/styles/tailwind.css` | Tailwind import + source scan |
| `apps/web/src/styles/theme.css` | Live design tokens and base rules |

## Important Build Facts

- Root build command: `pnpm run build` -> release guard (`scripts/check-web-auth-backend.mjs --production-branch-only`), then `turbo run build`.
- Root dev command: `pnpm run dev` -> `turbo run dev` for `apps/web` and `apps/api-worker`. `dev:legacy` swaps in `apps/api`, where the current web app cannot sign in.
- Required Node version: `>=22.13`.
- Local web dev port: `9200`.
- Local API default port: `9201`.
- Root typecheck command: `pnpm run typecheck`.
- Root unit-test command: `pnpm test`; `ci.yml` runs the parts of `pnpm run test:ci` side by side on pull requests and before each Staging release.
- API importer test command: `pnpm --filter @writebuddy/api test:writing-questions-importer`.
- That importer test command currently exits 0 but runs 0 tests.
- API grading eval dry-run command: `pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/sample-cases.json --dry-run`.
- API grading eval test command: `pnpm --filter @writebuddy/api test:grading-evals`.
- API grading eval scorer command: `pnpm --filter @writebuddy/api score:grading-eval -- --input <cases.json> --runs <eval-output.jsonl> --report-dir <dir>`.
- Writing framework dry-run command: `pnpm --filter @writebuddy/api eval:writing-framework -- --input src/grading-evals/fixtures/writing-framework-cases.json --models gpt-4o-mini --judge-model gpt-5.4-mini --repeat 3 --dry-run`.
- Writing framework live command requires a `--judge-model` distinct from every generation model plus `--baseline-runs <stamped-target-commit-baseline.jsonl>`; it persists the baseline artifact hash in every candidate row.
- Baseline orchestration command: `pnpm --filter @writebuddy/api baseline:writing-framework -- --input src/grading-evals/fixtures/writing-framework-grading-baseline-cases.json --output <fresh-baseline.jsonl> --source-worktree <clean-target-worktree> --expected-commit <independently-selected-target-sha> --provider-base-url <explicit-url> --models gpt-4o-mini --repeat 3 --max-attempts 2`.
- Writing framework gate command: `pnpm --filter @writebuddy/api gate:writing-framework -- --input src/grading-evals/fixtures/writing-framework-cases.json --runs src/grading-evals/output/writing-framework.jsonl --baseline-runs <stamped-target-commit-baseline.jsonl> --baseline-commit <target-sha> --repeat 3`.
- Sample framework operator command (optional warm-cache tool; lazy generation covers misses on demand): `pnpm --filter @writebuddy/api prewarm:sample-essay-framework -- --version <version> [--apply]`. There is no activation/rollback pointer — rollout is purely code-version keyed. Writing-guide prewarm: `pnpm --filter @writebuddy/api prewarm:writing-guide` (dry-run default, `--apply`, `--task`, `--batch-size`; local-only — refuses `NODE_ENV=production`). Local-only full learning-content sweep (dev DB only; refuses `NODE_ENV=production`): `pnpm --filter @writebuddy/api prewarm:learning-content [--apply]` — dry-run default, per-question tracking reports to `plans/reports/`; run only one prewarm at a time.
- Root Playwright E2E command: `pnpm run test:e2e`.
- API importer dry-run command: `pnpm --filter @writebuddy/api import:writing-questions -- --input <file>`.
- API importer write command: add `--apply`.
- Owner self-comment cleanup: `pnpm --filter @writebuddy/api cleanup:owner-share-comments` (dry-run) or append `-- --apply` after the owner-comment guard is deployed.
- Web deploy command: `pnpm run deploy:web` (release guard, `contracts` and Vite build, then `cf deploy ./dist --mode production`). **It releases straight to the production Worker `write-buddy`**, without the approval, bundle check and version tag of `deploy-production.yml`, so do not use it; see the [maintenance runbook, section 5.1](./cloudflare-migration-maintenance-runbook.md#51-cổng-tiền-điều-kiện-pre-cutover-gates).
- Blog dev/build: `pnpm --filter @writebuddy/blog dev` (Astro on port `9202`) / `build`; deploy via `pnpm run deploy:blog` (`wrangler pages deploy apps/blog/dist --project-name writebuddy-blog`).
- Web output directory: `apps/web/dist/`.
- API output directory: `apps/api/dist/`.
- Contracts output directory: `packages/contracts/dist/`.
- API Docker image build command: `docker build -f apps/api/Dockerfile -t writebuddy-api:test .`.
- Releases go through `deploy-staging.yml` and `deploy-production.yml`; see the [deployment guide](./deployment-guide.md#staging-and-production-releases). `deploy-api.yml` only redeploys an existing legacy API image by hand.
- No root lint script is defined yet; root Playwright E2E covers only Full Test (`tests/e2e/full-test.spec.ts`).
- `deploy:blog` uploads to the Cloudflare Pages project `writebuddy-blog`. The production web Worker `write-buddy` is described in `apps/web/cloudflare.config.ts` and released by `deploy-production.yml`; `deploy:web` reaches the same Worker without its checks, so do not use it. Production secrets and project setup remain operator-managed.

## Current Risks

- Server-side grading still depends on configured runtime services and is not a production launch guarantee.
- Model/prompt grading changes should go through the offline eval harness and IELTS teacher review before release acceptance; user exceptions must be recorded separately from gate pass/fail.
- Browser results are still transient in `/results`, but saved submission detail can replay enriched grading feedback after refresh.
- Progress tracking (`/tracking`) is API-backed from persisted grading results; drills remain demo data, not analytics derived from essay input.
- Full Test uses browser-persisted demo state and a shared quota boundary, but its results are still not durable history.
- Payment SSE fan-out and leaderboard cache are process-local (no Redis); do not scale API replicas without a cross-process transport.
- `apps/web/vite.config.ts` includes a custom `figma:asset/*` resolver, but the referenced asset directory is absent.
- `release-manifest.json` is large and should be treated as generated metadata unless a later workflow proves otherwise.
- The API is live and compose-managed, but post-cutover cleanup and broader production hardening still remain.
- Email leads are captured but not yet integrated with a marketing automation or CRM backend.
- Imported writing questions are draft-only and hidden from public web reads until a publish workflow exists.
- Real source exports and Atlas connection values must stay local.
- File grading depends on OpenAI multimodal extraction for images/PDFs and `mammoth` for DOCX, so the runtime needs those dependencies plus the memory-upload limits configured in the controller.

## High-Signal File Notes

- `apps/web/src/app/query-client.ts` sets the TanStack Query defaults for retries and focus refetching.
- `apps/web/src/app/server-state-query-options.ts` centralizes query keys and fetchers for server state.
- `apps/web/src/app/app-flow-store.ts` owns the selected question, displayable grading result fields, and persisted Full Test pair/timer/live-draft/violation/result/error state; normal essay text is stripped before storage and optional replay data stays in the submission/history layer.
- `apps/web/src/app/api-client.ts` is the single HTTP client for writing-question, writing-guide, collocation, sample-essay, grading, Full Test grading, shared-submission/comment, product-feedback, and email-leads requests.
- `apps/web/src/app/components/global-feedback-button.tsx` renders the Góp ý button in the page chrome + dialog; `feedback-visibility.ts` hides it only on active `/full-test` sessions.
- `apps/api/src/feedback/feedback.controller.ts` exposes authenticated `POST /feedback`; service persists allowlisted fields with server-derived `userId`/`createdAt`. Admin inbox is `GET /admin/feedback` on `AdminController`, not the public feedback controller.
- `apps/web/src/app/app-shell.tsx` reads flow state and maps internal routes to sidebar highlighting.
- `apps/web/src/app/app-section-routes.ts` maps visible sections and internal writing-flow screens to URL paths.
- `apps/web/src/routes/*.tsx` render app sections through TanStack Router file routes.
- `apps/web/src/routes/_fullscreen/*.tsx` gate the fullscreen Full Test flow behind auth and persisted browser state.
- `apps/web/src/app/components/app-sidebar-menu.tsx` owns the top-level navigation presentation.
- `apps/web/src/app/components/question-selection.tsx` is the initial writing flow screen.
- `apps/web/src/app/components/custom-question-setup.tsx` keeps the custom checker prompt, one-file upload, and quota gate local to the feature view while preserving browser-only preview for Task 1 prompt images.
- `apps/web/src/app/components/custom-question-essay-upload.tsx` accepts one file at a time, hides the textarea while a file is selected, and validates image/PDF/DOCX types plus the 10 MB cap.
- `apps/web/src/app/components/full-test-setup.tsx` blocks when quota remaining is below 2 and now fetches Task 1 and Task 2 randomly and independently, falling back to local questions if either request fails or returns empty.
- `apps/web/src/app/components/full-test-session.tsx` renders the exam-like split session UI, restores live drafts, uses a single 60-minute timer across both tasks, and integrates the client-side proctor warning/forced-submit boundary.
- `apps/web/src/app/hooks/use-exam-proctor.ts` debounces focus/visibility/fullscreen signals, adds an unclean-reload penalty, warns for the first two violations, and force-submits on the third while re-arming after failed submission.
- `apps/web/src/app/components/full-test-results.tsx` shows `no_response` tasks, computes Task 2-weighted Overall, and preserves the partial Task 2 retry path without discarding Task 1 state.
- `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx` shows API-backed guidance and generic fallbacks when the request fails.
- `apps/web/src/app/components/essay-submission/collocation-suggestions-panel.tsx` shows API-backed English collocations with Vietnamese meanings and generic fallbacks when the request fails or malformed legacy data is returned.
- `apps/web/src/app/components/essay-submission/writing-timer.tsx` owns the standalone 20:00/40:00 countdown, the final-five-minute warning state, and the zero-time expiry label.
- `apps/web/src/app/components/question-selection.tsx` shows API-backed prompts and fallback cards when the question query fails.
- `apps/web/src/app/components/EssaySubmission.tsx` receives the selected prompt, background-prefetches eligible sample essays, handles model-answer mode, renders read-only task/type badges for custom-question submissions, owns the standalone time-up dialog, and can reopen revision editing from file-extracted content.
- `apps/web/src/app/components/GradingResults.tsx` shows the result-first experience after submit, including deterministic word-count warnings, optional validated holistic strengths, optional sub-criteria (paragraph feedback hidden), criterion-colored controlled tabs, click-to-tab essay annotations, an iPad-landscape-friendly `lg` split, and the four-paragraph essay rewrite section with exactly 10 improved collocations plus upgraded score metadata (no PDF/export/email UI).
- Admin Ops: `AdminGate` probes `GET /admin/me`; non-admin deep links redirect to `/questions`. API admin routes stay class-guarded with `AuthGuard` then `AdminGuard`. Web admin navigation uses `admin-nav.ts` (`isAdminNavItemActive`) for active-state logic in `admin-sidebar-menu.tsx`.
- `apps/api/src/grading/grading-email.service.ts` auto-sends the grading report after each grade via `autoSendAfterGrade` (idempotent, daily-capped, verified-email-gated, soft-failing) with a `{WEB_APP_ORIGIN}/submissions/{submissionId}` deep link; there is no PDF pipeline.
- `apps/api/src/grading/grading-prompt-builder.ts` injects Task 1 chart feedback guidance (single time point → comparison language; ≥2 → trend language; map/process caveat) and Task 2 concrete-example rules into the grading system prompt.
- `apps/api/src/grading/grading-rewrite-prompt-builder.ts` injects the Task 2 body framework into improved-essay rewrites only, with controlled expansion of at most one hypothetical illustration.
- Vocabulary lookup now uses `phonetic` as its sole pronunciation field, normalizes values to `/.../`, and validates cache responses before returning them. `apps/api/src/vocabulary/vocabulary-prompt-builder.ts` and `apps/api/src/grading/grading-rewrite-prompt-builder.ts` both require IPA phonetic symbols (schwa ə, stress marks ˈ ˌ, length ː, consonants/vowels) and forbid English respelling such as `/thuh/` or `/kuhm-PEHRZ/`; British phonetic preference applies for IELTS context. The rewrite builder additionally requires space-separated IPA for multi-word phrases.
- `apps/web/src/app/auth-return-url.ts` sanitizes auth return URLs and preserves retry query params for fullscreen submit flows.
- `apps/web/src/app/components/email-capture-inline.tsx` renders an inline email form with a `source` prop; placed after the features section on the landing page for unauthenticated visitors.
- `apps/web/src/app/hooks/use-email-capture.ts` wraps email capture mutations with error handling and loading state.
- `apps/web/src/app/components/ErrorTracking.tsx` and `apps/web/src/app/components/DrillExercises.tsx` are self-contained demo modules.
- `apps/web/src/styles/theme.css` is the active runtime theme source, not `default_shadcn_theme.css`.
- `packages/contracts/src/grading-contracts.ts` separates integer-only generated grading/rewrite schemas from half-band-compatible public/replay schemas; fresh rewrite model output uses exactly four `{ role, content }` items while the public response remains `fullEssayRewrite: string`.
- `packages/contracts/src/improved-essay-paragraph-structure.ts` owns canonical four-paragraph join/split validation shared by API cache paths and web rendering.
- `apps/api/src/main.ts` bootstraps the NestJS API server.
- `apps/api/src/grading/grading.controller.ts` exposes both `POST /grading` and `POST /grading/from-file`; the latter validates multipart metadata, extracts text, and reuses the existing grading service.
- `apps/api/src/grading/file-extraction.service.ts` handles image, PDF, and DOCX extraction with OpenAI or `mammoth`, caps extracted content at 8000 chars, and rejects empty extractions.
- `apps/api/src/grading/grading.controller.ts` exposes `POST /grading/full-test` with `@QuotaCost(2)`, partial-result behavior when Task 2 fails after Task 1 succeeds, and a quota-guarded `POST /grading/:submissionId/rewrite`.
- `apps/api/src/grading/grading.service.ts` validates integer generated criteria, derives overall and word-count warnings server-side, sanitizes optional holistic strengths, persists replayable result fields, dedupes aligned inline errors, and logs invalid model output metadata.
- `apps/api/src/grading/grading-band-scores.ts` is the deterministic overall-band calculator shared by production grading, rewrite scoring, and eval normalization.
- `apps/api/src/grading-evals/run-grading-eval.ts` runs private offline grading comparisons without DB writes and supports an API-key-free dry-run.
- `apps/api/src/grading-evals/score-grading-eval.ts` scores stored eval JSONL output into scrubbed reports without printing full essays.
- `apps/api/src/writing-questions/writing-questions.controller.ts`, `apps/api/src/grading/grading.controller.ts`, and `apps/api/src/email-leads/email-leads.controller.ts` expose the web-facing API routes.
- `apps/api/src/writing-questions/writing-questions.service.ts` filters public question reads to `status: "published"`.
- `apps/api/src/writing-questions/sample-essay.service.ts` owns public reads with lazy on-first-access generation; operator prewarm lives in `sample-essay-framework.service.ts` and `prewarm-sample-essay-framework.command.ts`. T1 inventory: `task1-visual-inventory.service.ts`. T2 sample template/role set: `task2-sample-template-selector.ts`. Guide language check (generate/PATCH only): `writing-guide-language-check.ts`.
- `apps/api/src/writing-questions/collocation.service.ts` lazily generates and caches collocation groups with `{ phrase, meaning }` items for published questions.
- `apps/api/src/email-leads/email-leads.service.ts` handles MongoDB upsert with deduplication on unique email index.
- `apps/api/src/writing-question-importer/writing-question-repository.ts` is the MongoDB persistence boundary for draft question records.

## Open Questions

- Should `release-manifest.json` stay tracked as a generated artifact or be documented as external metadata only?
- Should the missing `src/assets` directory be created in a future cleanup pass?
- Should the current API grading path become the production boundary after hardening?
- Should Full Test keep its browser-persisted demo state once the app gains durable history?
