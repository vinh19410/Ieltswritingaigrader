# System Architecture

Last updated: 2026-10-05

## Overview

2026-08-18 official release **v0.0.50**: writing-guide English leak, Task 1 visual inventory, Task 2 sample templates (issues #225 / #228 / #226; PRs #227 / #229 / #230). T1 learning gen fails closed on invalid/missing image — supersedes the v0.0.43 lenient text-only downgrade for learning surfaces (owner: `apps/api/src/writing-questions/task1-visual-inventory.service.ts`). Inventory is one luna vision persisted on `writing_questions.visualInventory`; G/C/E still generate from inventory text; official DeepSeek stays text-only. T1 cache hits require a matching `visualContentHash` against the current inventory (`hasMatchingTask1VisualStamp`). English teacher-language check is generate + admin PATCH only (`validateGeneratedWritingGuide`) — not parse-on-read, so a stale EN current-stamp still serves. T2 sample essays miss lazily under `IELTS_WRITING_FRAMEWORK_VERSION` = `2026-08-18-v1` (`selectTask2SampleTemplate`); do not fleet-prewarm this release. `GUIDE_SCHEMA_VERSION` stays `2026-08-16-v1`.

2026-08-18 official release **v0.0.48**: admin QC + learning-content model isolation (issues #214 / #216 / #196 / #220 / #222; PRs #215 / #217 / #219 / #221 / #223). The questions list exposes `submissionCount`. Edit lives at `/admin/questions/$questionId` with zero-AI `GET|PATCH` learning surfaces (`AdminQuestionLearningContentService`). Draft generate/review is `POST /admin/questions/:id/generate-*`; one section button force-regenerates G→C→E. Learning surfaces resolve `LEARNING_CONTENT_MODEL` (code default `deepseek-v4-flash`) and do **not** read `OPENAI_MODEL` — pin `LEARNING_CONTENT_MODEL=gpt-5.6-luna` on the VPS before this image if `/v1/models` is not confirmed. No cache-version bump.

2026-08-16 official release **v0.0.47**: parse-on-read gate for stale Task 2 guide/sample caches (issue #210 / PR #212). Cached guides and samples are re-validated on read, not just version-stamped: a guide is a hit only when its stamp matches and its sections re-parse through the current framework (`isCachedWritingGuideCurrent` / `isFreshGuide` in `apps/api/src/writing-questions/writing-guide-model-output.ts`), and a sample is a hit only when its source hash matches and `normalizeSampleEssaySections` still normalizes it. A cached 3-part Task 2 essay regenerates on demand instead of 503ing before regen; the legacy Task 2 fallback serves only when it still maps through `toResponse` (superseding the v0.0.46 note above), otherwise the generation error re-surfaces. A fail-fast `unsupported task` check before every AI call closes a paid regen loop for out-of-enum docs. No `GUIDE_SCHEMA_VERSION` bump — the gates read the running code.

2026-08-16 official release **v0.0.46**: Task 1 overview convention is 2–3 qualitative sentences with no specific figures (issue #209 / PR #211). New fail-closed lint `apps/api/src/ielts-writing-framework/ielts-writing-overview-figure-lint.ts` (years/age-bands allowlisted) backs the structure-validator rule `overview_specific_figures`, and the overview sentence band widened from exactly 2 to 2–3. Sample-essay, writing-guide, and rewrite prompt builders teach the convention (Task 2 rules unchanged); grading coaching neither requires numerals in the overview nor deducts Task Achievement solely for figures there — a teaching convention, not a grading penalty. `GUIDE_SCHEMA_VERSION` and `IELTS_WRITING_FRAMEWORK_VERSION` = `2026-08-16-v1` lazily regenerate the guide and sample caches. The public Task 1 sample GET fails closed: after a lazy-generation failure, a fallback (older framework entry or legacy essay) is served only when its own overview is figure-clean, otherwise 503; Task 2 keeps the legacy fallback. Web Task 1 overview placeholder copy (en/vi) teaches the same rule.

2026-08-16 official release **v0.0.45**: writing-guide panel label/hint pairs stack below a 272px pane width and row out above it via the named container query `@container/guide` on a full-pane wrapper (`apps/web/src/app/components/essay-submission/writing-guide-panel.tsx` + `writing-guide-section-primitives.tsx`), so iPad narrow 3-column panes stop clipping hint text (issue #207 / PR #208). No layout-contract, API, or DB change.

2026-08-16 official release **v0.0.44**: official-question submit shows the three-column guide | editor | collocations layout from the `lg` 1024 breakpoint instead of `xl` 1280 (issue #204 / beta PR #205). The layout contract lives in `getEssaySubmissionLayout` (`apps/web/src/app/components/essay-submission/essay-submission-layout.ts`); custom questions still hide the collocation pane; DeviceGuard and the Full Test exam pane are unchanged. Learning-content prewarm run reports were added under `plans/reports/`. No contract, API, or DB change.

2026-08-16 official release **v0.0.43**: Task 1 writing guides moved from four `generic` sections to the Task 2-style teacher scaffold — new contract kinds `t1-introduction` / `t1-overview` / `t1-body` ×2 with a `visualType` enum (`no-change` | `changes-over-time` | `map` | `process`) that drives overview/body strategy (`packages/contracts/src/writing-question-contracts.ts`); `GUIDE_SCHEMA_VERSION` = `2026-08-15-v2` keys lazy regeneration, and a parser parity gate requires exactly the four scaffold sections in order. Guide image input was lenient at ship time — an invalid question image downgraded generation to text-only instead of failing (unlike the sample-essay hard requirement). **Superseded for T1 learning gen in v0.0.50** (fail-closed; see the official note above). Collocations became a type-aware versioned cache (`COLLOCATION_PROMPT_VERSION` in `apps/api/src/writing-questions/collocation.service.ts`): serve only when the stored version matches and groups parse, in-flight-deduped regeneration, serve-stale on regeneration failure, and the Task 1 register picked from the guide's `visualType`. Sample essays anchor on the new scaffold kinds (Task 1 introduction exactly 1 sentence) and drop unparseable cached collocation sets instead of crashing. The web renders Task 1 scaffold views (generic fallback retained) and highlights suggested collocations in read-only sample essays. New local-only prewarm CLI `prewarm:learning-content` sweeps guide → collocations → sample essay (dry-run default, `--apply`, per-question reports to `plans/reports/`, refuses `NODE_ENV=production`, aborts after 10 consecutive provider errors); `ValidatedWritingGenerationError` now carries the provider cause so outages are distinguishable from validation failures. Contract changes additive-only.

2026-08-15 official release **v0.0.41** (ships the develop window since v0.0.39): Task 2 `logicAnalysis` entries anchor to the learner's essay with optional `essayQuote`/`whatChanged`/`whyClearer` (`packages/contracts/src/grading-contracts.ts`; the API drops quotes that are not substrings of the essay; web renders a "Câu trong bài" blockquote + change lines in `apps/web/src/app/components/grading-logic-analysis-section.tsx`). Task 1 improved-essay rewrite prompt gained academic report-vocabulary guidance (prompt-only; Task 2 prompt byte-identical). Writing guide redesign: no embedded collocations (parser strips leftovers), academic register rules, bold main ideas in the guide panel; `GUIDE_SCHEMA_VERSION` = `2026-08-14-v2` keys the versioned `writingGuide` cache on the question doc. Task 2 teacher scaffold + operator guide prewarm CLI (`prewarm:writing-guide`, p-limit batch concurrency). Sample essays now generate lazily on first public GET under the compiled `IELTS_WRITING_FRAMEWORK_VERSION` (deduped, anchored to cached guide + collocations, legacy fallback, else 503); the `sample_essay_framework_config` activation collection is removed — no activation/rollback pointer, prewarm is an optional warm-cache tool. Contract changes additive-only.

2026-08-11 official release **v0.0.36**: Logic Analysis redesign, admin watermark removal, admin question image upload, and a dev-to-prod writing-questions migration script. Task 2 grading now emits a structured `logicAnalysis` array with an eight-label `flawType` taxonomy (`LOGIC_FLAW_TYPES` in `packages/contracts/src/grading-contracts.ts`); `flawType` is `z.preprocess`-coerced so hallucinated labels never reach the UI, and the field is optional so stored results without it still parse. The web renders a 3-column "Logic hiện tại → Vấn đề → Logic nên viết" table (`apps/web/src/app/components/grading-logic-analysis-section.tsx`). Task 2 no longer requests, templates, or persists `paragraphFeedback` (historical Task 2 docs that still carry it are hidden by the UI). Admin can remove YouPass watermarks via OpenAI `gpt-image-2` `images.edit` (`POST /admin/questions/:id/remove-watermark`, lazy-init on `OPENAI_API_KEY`) and can upload question images directly to R2 (`POST /admin/questions/upload-image`, replacing the Image URL text field). Operator-only migration CLI `migrate:writing-questions-dev-to-prod` ships dry-run-default with `contentHash` upsert, dual-URI guard, and explicit `--apply` gate; never called by app runtime. No DB schema changes — all contract changes add optional fields only.

2026-07-28 official release **v0.0.33**: API deploy job slimmed to binary swap only (DB confirm, rollback-tagged compose up, `/health`, `/version`). Migration and sample-framework prewarm stay operator/runbook; runbook requires pausing auto-deploy during vocabulary migration. Prior **v0.0.32** removed Redis from the API runtime. Payment order-status SSE and leaderboard cache are process-local (single API replica; no cross-process fan-out). Successful `main` image publish auto-deploys that SHA when `PRODUCTION_MONGODB_DB_NAME` is set; `workflow_dispatch` still redeploys a published SHA with explicit DB confirmation.

2026-07-27 official release **v0.0.31**: Task 1 error severity taxonomy; grading PDF pipeline removed in favor of server auto-email with `{WEB_APP_ORIGIN}/submissions/{id}` deep-link; admin users list + read-only detail/history; teacher framing / rewrite reliability. Deploy checklists require `WEB_APP_ORIGIN` https.

2026-07-26 grading report auto-email + PDF removal: the entire grading-PDF pipeline (client export/print,
server render/R2 artifact/job queue, `POST /grading/email-pdf|email-report|pdf/ensure`, and the
`grading_pdf_*` collections) is deleted. After each successful grade the API auto-sends a report email
server-side via `GradingEmailService.autoSendAfterGrade`, called fire-and-forget from `GradingController`
(`POST /grading`, `/grading/from-file`, `/grading/full-test`). The email carries no attachment; its
"Xem kết quả" CTA deep-links to `{WEB_APP_ORIGIN}/submissions/{submissionId}` (Full Test uses the durable
`fullTestSessionId` for idempotency and Task 1's submission id for the link). Sends stay idempotent on the
send key (`grading_email_sends`), daily-capped (`grading_email_daily_counters`), require a Clerk-verified
primary email on the legacy API (fails closed), and soft-fail so a send error never blocks grading. Auto-send is gated by
`user_settings.emailGradingPdf`, now defaulting to `true` for new/missing users while any stored `false`
opt-out is preserved; the one-time `emailGradingPdfPromptSeen` nudge is gone. Requires `WEB_APP_ORIGIN`;
when unset the auto-email is skipped. R2/Mongo cleanup ships as an operator dry-run script,
`apps/api/src/scripts/purge-grading-pdf-artifacts.ts`.

2026-07-25 (superseded by 2026-07-26): historical client PDF upload + `POST /grading/email-pdf` path and
opt-in nudge UI. No longer current — see the 2026-07-26 entry.

2026-07-24 official release **v0.0.30**: Admin `/admin` navigation refactored from header tabs to a dedicated left sidebar; `admin-nav.ts` provides `isAdminNavItemActive` and the `AdminNavItem` type, consumed by `admin-sidebar-menu.tsx`. Auth gating unchanged. API phonetic prompt hardening: `vocabulary-prompt-builder.ts` and `grading-rewrite-prompt-builder.ts` now require IPA symbols and forbid English respelling for IELTS context; no schema or API contract change.

2026-07-23 official release **v0.0.28**: Admin Ops Console and IELTS writing framework ship together. Admin APIs live under `/admin/*` with class-level `AuthGuard` + fail-closed `AdminGuard` (`ADMIN_USER_IDS` CSV). Web operators use a separate `/admin` shell (Usage/Cost + Feedback inbox + Users directory) gated by `GET /admin/me`; student product nav has no admin entry. Rewrite generation hard-gates exactly 10 essay-matched collocations before persistence/cache hit. 2026-10-05: `AdminGuard` became role-aware (`@RequireAdminRoles` metadata, default `['admin']`) with a second `CONTENT_EDITOR_USER_IDS` allowlist for content editors scoped to `/admin/questions*`; `/admin/me` returns `role` and the web shell redirects content editors accordingly.

2026-07-23 IELTS writing framework: sample essays, fresh improved-essay rewrites, and grading coaching share canonical Task 1/2 guidance while official descriptor scoring remains separate. Public sample GET was cache-only with operator staging + atomic activation until 2026-08-15 (v0.0.41): first access now generates lazily under the compiled framework version and the activation pointer is gone. Standard Task 1 rewrites load the published visual only after matching the submission snapshot, including a bounded SHA-256 digest of the visual bytes; custom, missing, changed, or unavailable visuals are internally marked source-completeness unverifiable. Fresh sample/rewrite generation has one structural repair at most, provider retries disabled, awaited paid-attempt telemetry, and process-local request coalescing. The offline eval runner dispatches grading/rewrite/sample surfaces and fail-closes facts, stance, fabricated statistics, prompt injection, and system-canary leakage.

2026-07-22 (superseded by 2026-07-26): historical client-only grading PDF export (`PdfExportDocument` / `html2canvas-pro` / `jspdf`). No longer current — see the 2026-07-26 entry.

2026-07-21 grading feedback framework update: grading prompts add Task 1 chart guidance and Task 2 concrete-example rules; improved-essay Task 2 rewrites inject a body framework with controlled expansion. Prompt-only change — no schema or API contract change.

2026-07-21 product feedback update: authenticated users can submit product feedback via a mini extended Góp ý FAB on app-shell and fullscreen routes (hidden during active Full Test). Client posts to authenticated `POST /feedback` with type, message, optional allowContact, and allowlisted context (`path`, `locale`, `appVersion`, plus optional `screen` and opaque exercise ids — no essay/grading data). API stores documents in MongoDB `feedback` with server-derived `userId` and `createdAt`. Docs now also carry `status` (`pending` by default; legacy docs without the field read as `pending`) + `processedAt` for admin triage.

2026-07-21 grading/Full Test update: `POST /grading` computes task-specific word-count warnings server-side and accepts only a valid optional 5–7-item strengths summary from model output. Full Test Overall uses `(Task 1 + 2 × Task 2) / 3`, rounded to nearest `0.5`; empty task content becomes `no_response` band 0 without AI grading or essay persistence.

2026-07-21 exam-session update: Full Test live drafts and violation count are browser-persisted. A client-side proctor monitors focus, visibility, fullscreen exit, reload, and unclean leave transitions; two violations warn, while the third force-submits the current drafts. This is browser enforcement, not a server-verified invigilation boundary.

2026-07-13 scoring contract update: newly generated original and upgraded criterion bands are integers `4..9`. Backend code derives both overall bands from the four criteria and rounds to nearest `0.5`. Public grading, rewrite, and submission-detail replay schemas remain half-band compatible so legacy `.5` criterion records stay readable and unchanged.

2026-07-13 improved-essay structure update: fresh model output uses exactly four task-specific `{ role, content }` items. The API validates role order and paragraph content, joins the four items with canonical blank lines into the existing public/persisted `fullEssayRewrite` string, and uses the same shared structural gate for cache replay and frontend rendering.

The repo is a pnpm/Turborepo workspace. The user-facing product flow runs through the Vite/React web app. TanStack Router maps visible app sections and internal writing-flow screens to URL routes, TanStack Query owns API-backed server state, and Zustand owns memory-only selected-question/display-result flow state plus browser-persisted Full Test demo state. Two APIs exist: `apps/api-worker` (Hono + Cloudflare D1, Better Auth) is the replacement and the only one the current web app can sign in to; `apps/api` (NestJS, Clerk) still serves production. The rest of this paragraph describes `apps/api`. The NestJS API exposes published writing-question, writing-guide, collocation, sample-essay, grading, file-grading, Full Test grading, essay-rewrite-with-collocations/upgraded-score metadata, and email-lead endpoints backed by MongoDB and OpenAI runtime configuration. Importer drafts stay hidden from public question reads. The API also has a CLI-only grading eval harness for offline model/prompt comparison against private gold fixtures; the latest timeout-60 calibrated `gpt-4o-mini` plan is complete by user exception plus IELTS teacher approval assumption despite failed score/quote gates. The submit flow background-prefetches eligible sample essays so a warm cache fills instantly on toggle, while cold misses still follow the existing fetch-and-spinner/error path. Standalone submit routes now use a task-based countdown in the submit editor; Task 1 starts at 20:00, Task 2 starts at 40:00, the final 5 minutes switch to destructive warning state, and time-up opens a submit-or-continue dialog. Custom grading now runs directly from `/questions?tab=custom`, with one essay textarea, a single image/PDF/DOCX upload, typed JSON submissions through `POST /grading`, and multipart file submissions through `POST /grading/from-file`; the legacy `/submit/custom` route still exists for backward compatibility and renders read-only metadata badges plus Back navigation to `/questions?tab=custom`. Product route groups use a coarse-pointer device guard: phone-sized product surfaces show an unsupported notice, portrait tablets show a rotate notice, and public landing/auth/legal/onboarding routes remain unguarded. The grading prompt no longer requests `vocabularyEnhancements`; it requests optional `subCriteria` maps and complete contextual sentence corrections. Task 1 grading requests `paragraphFeedback` (per-paragraph comment + rewrite, rendered via `GradingParagraphFeedbackSection`); Task 2 grading no longer requests, templates, or persists `paragraphFeedback` — the structured `logicAnalysis` + `sentenceCorrections` tables replace it, and historical Task 2 docs that still carry it are hidden by the UI. The Task 2 result UI renders only `logicAnalysis` of the two tables: the `sentenceCorrections` table is display-suppressed on Task 2 because the full-essay rewrite already realizes its rewrites, while the persisted data still feeds that rewrite. `subCriteria` maps remain accepted by the contract but hidden from the result UI display. The result UI dedupes aligned inline error spans, uses controlled criterion-colored score tabs, selects the matching tab when an essay highlight or inline error item is clicked, and uses the `lg` split breakpoint for tablet landscape. The essay rewrite section auto-loads when `submissionId` is present, returning a full rewrite, 10 improved collocation phrases, 4 upgraded criterion bands, derived upgraded overall band, and word count; complete cached rewrites replay the same metadata. Auth (Clerk on this legacy API) and quota guards exist, and Full Test is a random-only prototype flow with browser-persisted session/result state, an exam-like split session UI, and a 2-credit grading boundary while keeping its shared 60-minute timer hidden from the standalone submit editor. The API is now compose-managed on a private VPS behind Caddy: the live container runs under `/opt/writebuddy`, binds `127.0.0.1:9001` only, and keeps the old manual container around for rollback until the cleanup window closes. There is still no durable essay history timeline, queue, billing, or web deployment adapter.

## Architecture Diagram

```mermaid
flowchart TD
  R[Root package.json] --> T[turbo.json]
  T --> W[apps/web]
  T --> API[apps/api]
  T --> C[packages/contracts]
  W --> A[apps/web/index.html]
  A --> B[apps/web/src/main.tsx]
  B --> QC[QueryClientProvider]
  QC --> RP[RouterProvider + router.tsx]
  RP --> RT[routeTree.gen.ts]
  RT --> S[Root route + App shell]
  S --> Q[/questions QuestionSelection]
  S --> D[/submit EssaySubmission]
  S --> CUST[/questions?tab=custom Direct custom checker]
  S --> E[/results GradingResults]
  S --> F[/tracking ErrorTracking]
  S --> G[/drills DrillExercises]
  S --> H[/plans SubscriptionPlans]
  Q --> RQ[React Query question read]
  RQ --> API
  Q --> Z[Zustand flow store]
  Z --> D
  CUST --> D
  D --> GM[Typed submit POST /grading]
  D --> FM[File submit POST /grading/from-file]
  GM --> API
  FM --> EX[FileExtractionService]
  EX --> API
  GM --> Z
  Z --> E
  API --> C
  API --> O[OpenAI grading]
  API --> EVAL[offline grading eval CLI]
  EVAL --> O
  API --> DB[(MongoDB)]
  API --> CLI[writing question import CLI]
  CLI --> DB
  API --> IMG[Docker image]
  IMG --> HUB[Docker Hub package]
  HUB --> VPS[VPS docker compose]
```

## Runtime Layers

### Bootstrap Layer

- `apps/web/index.html` provides the root DOM node and imports the Vite entry module.
- `apps/web/src/main.tsx` mounts the query client provider, router provider, and global styles.
- `apps/web/src/app/query-client.ts` centralizes TanStack Query defaults.
- `apps/web/src/router.tsx` creates the TanStack Router from `routeTree.gen.ts`.
- `apps/web/src/routeTree.gen.ts` is generated by the TanStack Router Vite plugin.

### App Shell Layer

- `apps/web/src/app/App.tsx` renders the root app shell.
- `apps/web/src/app/app-shell.tsx` hosts the sidebar shell and reads flow state for sidebar status.
- `apps/web/src/app/app-flow-store.ts` owns selected question, displayable latest grading result fields, and persisted Full Test pair/timer/live-draft/violation/result/error state; it does not store raw upload blobs or the submission-history replay payload.
- The sidebar shows Questions, Full Test, Submissions, Tracking, and Plans as top-level sections, plus Learn (with a Beta badge) when the web app was built with `VITE_LEARN_ENABLED=true` and Leaderboard when it was built with `VITE_LEADERBOARD_ENABLED=true`. Without its flag, `/leaderboard` or every `/learn` address redirects to `/questions`.
- `/learn` is the writing course; its lessons (`/learn/lesson/:id`) and graded tasks (`/learn/task/:id`) open full screen and also work on phones. `packages/contracts/src/learn-contracts.ts` owns the order of the steps, what unlocks them and the gate at the end, for web and API alike. The API stores progress in the `learn_*` D1 tables and grades a draft inside the request: it claims the draft in D1 first, so a repeated request neither costs a second grading nor asks the AI twice. A claim that never finished is given back when the module is next read.
- The sidebar highlights Questions while users are on internal `/submit` and `/results` writing-flow routes.
- The initial Questions route navigates to Submit after a prompt is selected.
- The Questions route also deep-links `?tab=custom` into the direct custom checker and `?tab=full-test` into the random-only Full Test setup panel.
- The `/_app` and `/_fullscreen` route groups are product surfaces and are wrapped by `ProductDeviceGuard`; public root/auth/legal/onboarding routes and authenticated shared-submission route `/shared/$shareToken` are not wrapped.
- Shared submissions use `submission_shares` (opaque token, owner, submission reference, active/disabled) and `share_comments` (shareId FK, commenter-only edit/delete, public/anonymous identity snapshot). Owner share endpoints live under `/submissions/:id/share`; viewers use `/shared-submissions/:shareToken` (+ comments). Comment writes share a 10-per-minute authenticated-user throttle, independent of proxy IP and grading quota. Shared grading payloads omit `submissionId` so rewrite generation cannot be triggered for viewers, and Sentry scrubbing masks capability tokens in both `/shared/` page paths and `/shared-submissions/` API paths.
- Submit navigates to Results after grading.

### Routing Layer

- `apps/web/src/routes/__root.tsx` renders the app shell and not-found UI.
- `apps/web/src/routes/index.tsx` redirects `/` to `/questions`.
- `apps/web/src/routes/questions.tsx`, `submit.tsx`, `results.tsx`, `tracking.tsx`, `drills.tsx`, and `plans.tsx` map current sections to URLs.
- `apps/web/src/routes/_fullscreen/full-test.tsx`, `apps/web/src/routes/_fullscreen/full-test.results.tsx`, and `apps/web/src/routes/_fullscreen/submit.$questionId.tsx` gate the fullscreen flows behind auth and persisted browser session state.
- Routes improve navigation and deep-linking, but they do not persist normal essay state across reloads.
- `/questions` writes selected question to Zustand before navigating to `/submit`.
- `/questions?tab=custom` activates the direct custom checker, and `/submit/custom` remains as the backward-compatible custom submit screen with read-only metadata badges and Back navigation to `/questions?tab=custom`.
- The custom checker submits typed essays through `POST /grading` or a single uploaded file through `POST /grading/from-file`.
- Direct empty `/submit/custom` visits redirect to `/questions?tab=custom` before any quota lookup runs.
- `/questions?tab=full-test` persists the random Full Test pair and timer start before navigating to `/full-test`.
- `/submit` writes successful grading results through the flow store, which keeps only display-safe fields before navigating to `/results`.
- `/full-test` and `/full-test/results` reuse the same display-safe grading result store for the two-task demo flow.
- Saved submission detail can replay optional sub-criteria and paragraph feedback (Task 1 only) from persisted grading results after refresh.

### Feature Layer

- The question selection component loads Task 1 and Task 2 prompts through React Query, exposes the Full Test setup tab, and shows local fallback cards when the API fails.
- The Full Test setup component supports random Task 1 + Task 2 selection only and blocks when the user has fewer than 2 credits left.
- The Full Test session component renders an exam-like fullscreen split layout with a read-only prompt pane, optional Task 1 image preview, persisted live drafts, live word count, Task 1/Task 2 switcher, shared 60-minute countdown, client-side proctor warnings/forced submit, and submit overlay.
- The Full Test results component renders dual task results, the exact Task 2 retry error when a partial response occurs, and a dedicated `Không có bài làm` panel for `no_response` tasks; weighted Overall treats each `no_response` task as band 0 while Task 2 keeps double weight.
- The essay submission component captures the selected prompt, task type, essay type, essay body, and optional read-only model-answer mode, prefetches eligible sample essays in the background, shows read-only task/type badges for custom questions, and owns the standalone task-based countdown plus time-up dialog.
- Direct custom grading reuses the shared `POST /grading` typed-text contract for typed input, while the file path uses `POST /grading/from-file` after extraction.
- The writing guide panel loads per-question writing guidance through React Query and shows generic guide content when the API fails.
- The collocation panel loads per-question English collocations with Vietnamese meanings through React Query and shows generic fallback groups when the API fails or returns malformed legacy data.
- The grading results component renders the band score breakdown, deterministic word-count warning when outside the task range, optional validated holistic strengths, optional sub-criteria (paragraph feedback hidden), criterion-colored controlled tabs, click-linked essay annotations, and an auto-loaded rewrite split into four separately highlighted paragraph elements without role headings.
- Owner result views have no client PDF export/print/email; grading reports are auto-emailed server-side after each grade with a deep link to `{WEB_APP_ORIGIN}/submissions/{submissionId}` (see the 2026-07-26 overview entry).
- The rewrite query disables automatic/remount retries, shows request-state chrome, and permits one manual retry. Custom typed/file grading shares a fixed full-viewport pending overlay and synchronous in-flight guard.
- The error tracking view renders API-backed progress, band history, and criterion error breakdowns with Recharts.
- The drill exercises view renders the local practice flow.
- The subscription plans view renders pricing cards.

### Client State Layer

- TanStack Query owns writing-question reads, writing-guide reads, collocation reads, sample-essay reads, prefetches, and grading mutation loading/error lifecycle.
- Zustand owns selected question, displayable latest grading result fields, and the browser-persisted Full Test demo state.
- Component state owns filters, pagination offset, essay content, timer, modal, vocabulary search, and the custom file selection state.
- Full Test persists the chosen question pair, timer start, live Task 1/Task 2 drafts, proctor violation count, display-safe task results, and Task 2 partial error in browser storage; normal standalone essay text is still not copied into Zustand.

### API Layer

- `apps/api/src/main.ts` bootstraps a NestJS server.
- `GET /health` returns a basic health payload.
- `GET /writing-questions` returns MongoDB-backed `published` question records only. Question status lifecycle is `draft` → `published` → `archived`: the importer only creates `draft` records (and preserves an existing record's status on re-import), while admins publish/hide/edit/soft-delete through the `/admin/questions` write path. The public response never exposes `status`, timestamps, `contentHash`, or `rawPayload`.
- `GET /writing-questions/:id/writing-guide` returns generated or stored writing guidance for `published` questions only.
- `GET /writing-questions/:id/collocations` returns generated or stored collocation groups for `published` questions only; the cache is version-keyed (`COLLOCATION_PROMPT_VERSION`) — cached groups serve only when the stored version matches and the groups still parse, otherwise regeneration runs (in-flight deduped) and a failed regeneration serves the stale set.
- `GET /writing-questions/:id/sample-essay` serves the entry cached under the compiled `IELTS_WRITING_FRAMEWORK_VERSION` for `published` questions. A missing or stale entry (source-hash mismatch against the question's cached writing guide/collocations; Task 1 also hashes `visualInventory`) triggers one deduplicated AI generation that persists under that version key; later reads are cache-only. On generation failure Task 2 may serve the pre-framework legacy essay when it still maps; Task 1 rethrows (503). Owners: `apps/api/src/writing-questions/sample-essay.service.ts`, `task1-visual-inventory.service.ts`.
- `POST /vocabulary/lookup` reads the `vocabulary_cache` collection and returns a validated vocabulary result with only the canonical `phonetic` field; pronunciation values are normalized to one `/.../` pair. `apps/api/src/vocabulary/vocabulary-prompt-builder.ts` requires IPA phonetic symbols and forbids English respelling (e.g. `/thuh/`, `/kuhm-PEHRZ/`) with British preference for IELTS context.
- `apps/api/src/scripts/migrate-vocabulary-cache-phonetic.ts` is a one-time, non-startup maintenance command. It defaults to dry-run, requires explicit DB confirmation for writes, applies per-document CAS updates, and must be run before strict vocabulary code is deployed.
- On-demand and operator-prewarm sample generation are owned by `apps/api/src/writing-questions/sample-essay-framework.service.ts` and `apps/api/src/commands/prewarm-sample-essay-framework.command.ts` (no activation pointer; entries are keyed purely by framework version).
- `POST /grading` validates the shared request schema and delegates to server-side grading.
- `POST /grading/from-file` accepts one multipart file plus prompt metadata, validates the file size and essay metadata, extracts text, and then delegates to the same grading service.
- `POST /grading/full-test` validates the shared Full Test request schema, grades Task 1 then Task 2 in sequence, returns per-task union results where empty/whitespace content becomes `no_response` without AI grading or essay persistence, and is decorated with `@QuotaCost(2)`.
- `POST /grading/:submissionId/rewrite` is auth- and quota-guarded. Fresh model output must contain exactly four task-specific role/content items and pass canonical word/sentence checks (Task 1 overviews: 2–3 qualitative sentences with no specific figures — validator rule `overview_specific_figures`); one repair call is allowed. Framework generation also hard-gates exactly 10 essay-matched topic collocations (all must appear in the rewrite); partial lists are rejected so they are never persisted as a permanent cache miss. Standard Task 1 rewrites attach the published visual only when current task/type/prompt, normalized URL, and a freshly fetched SHA-256 content digest match the saved submission snapshot. Visual fetches revalidate redirects against trusted hosts, require image content, time out after five seconds, and stop above 5 MiB; changed/custom/missing/unavailable cases remain `unverifiable`. Same-process misses coalesce, and quota is refunded only when failure occurs before provider work begins.
- Rewrite cache hits, legacy fallback, submission replay, and web cache availability require the stored rewrite string to split into exactly four non-empty paragraphs **and** exactly 10 aligned collocations. Structurally invalid cache data regenerates and is never returned as fallback.
- Fresh grading/rewrite model responses use generated-only integer criterion schemas. Public response/replay schemas keep legacy half-band compatibility.
- Original grading ignores model-provided overall arithmetic and derives overall before persistence/response. Fresh rewrite generation derives upgraded overall after integer-preserving floor enforcement; legacy `.5` cached scores replay without score-field mutation.
- Normal grading computes word count and task-specific warning metadata from submitted content, strips model-provided count fields, and keeps a strengths summary only when it contains 5–7 non-empty items.
- Grading output generation uses JSON mode, bounded feedback arrays, and invalid-output diagnostics such as finish reason, token counts, and response length.
- The grading prompt no longer requests `vocabularyEnhancements`; new grades do not produce vocabulary sections.
- Grading prompt builders inject task-specific feedback guidance: Task 1 chart language (comparison vs trend by time-point count; map/process caveat) and Task 2 concrete-example rules. Improved-essay Task 2 rewrites inject a body framework (`topic sentence → idea → example → effect`) with controlled expansion of at most one hypothetical illustration. The rewrite prompt builder also requires IPA phonetic symbols and forbids English respelling for collocation pronunciation fields, with space-separated IPA for multi-word phrases; British preference for IELTS context.
- `apps/api/src/grading/file-extraction.service.ts` uses OpenAI multimodal extraction for images and PDFs, `mammoth` for DOCX, and truncates extracted text to 8000 chars before grading.
- `apps/api/src/grading-evals/` contains the CLI-only offline eval harness with surface-discriminated grading/rewrite/sample cases, safe local PNG hydration, production prompt adapters, stable prompt/framework/config identity, baseline-bound JSONL output, grading metrics, and writing-framework semantic gates for idea distinctness, support completeness, logic-gap diagnosis, examples, source facts, and injection resistance. Live framework evaluation requires `OPENAI_API_KEY`; dry-run and unit tests remain key-free.
- `pnpm --filter @writebuddy/api eval:grading -- --input src/grading-evals/fixtures/sample-cases.json --dry-run` validates smoke fixtures without calling OpenAI.
- `pnpm --filter @writebuddy/api eval:grading -- --input <file> --models <a,b>` runs provider-backed offline comparisons when the OpenAI API key is configured.
- `pnpm --filter @writebuddy/api score:grading-eval -- --input <cases.json> --runs <output.jsonl> --report-dir <dir>` scores saved runs into Markdown, CSV, and JSON reports.
- Local development defaults the API to port `9201`.
- The API needs MongoDB and OpenAI env values for full local grading behavior.
- Dev/prod DB boundary: local dev reads `MONGODB_URI` from `apps/api/.env`/root `.env` and must target a dedicated dev database (local Docker or a separate dev Atlas cluster), never the production cluster. Production never reads these files — Render injects env at runtime (`MONGODB_URI` `sync:false`), the API Dockerfile strips `.env*`, and the VPS uses a server-side `env_file` — so repointing local `.env` isolates dev without touching prod. Seed dev from the committed `dump/` via `mongorestore` (see README "Dev Database"). This isolation covers MongoDB only; SePay/Cloudflare Email Service/R2 dev tokens may still be shared with prod until separately split.

### Auth Layer (`apps/web` + `apps/api-worker`)

- Better Auth runs inside the Worker (`apps/api-worker/src/auth/`) and stores users, sessions, accounts, verifications and rate limits in five `auth_*` D1 tables (`packages/db-d1/src/schema/auth.ts`). `auth_users.id` is the user id everywhere else in D1.
- The web app keeps the signed session token in `localStorage` (`wb_auth_token`) and sends it as `Authorization: Bearer`; it never sends cookies.
- Google sign-in is a redirect: web creates a nonce, `GET /auth/google/start` goes to Google, `GET /auth/google/finish` returns a one-time token to `/sso-callback`, and web exchanges it for a session only when the nonce matches.
- The Worker forwards only the auth paths the web app uses to Better Auth and answers 404 for the rest. Limits are counted per IP in D1.
- Password-reset and verification emails and the new-user Discord message go through `EVENTS_QUEUE`. All email is sent through Cloudflare Email Service: `apps/api-worker` uses the `EMAIL` binding, the legacy `apps/api` uses the REST API.
- Endpoints and variables: [API Worker README](../apps/api-worker/README.md). Release order and rollback: [maintenance runbook, section 5.3](./cloudflare-migration-maintenance-runbook.md#53-chuyển-mạch-active_backend--hono--rollback).

### Admin Ops Layer

This section describes the legacy `apps/api`. On `apps/api-worker` the same env names hold Better Auth ids (`auth_users.id`), are read on every request by `requireAdminRoles` (`apps/api-worker/src/middleware/admin-auth.ts`), and `GET /admin/users` reads `auth_users`.

- Enablement: two role allowlists read once at API startup — `ADMIN_USER_IDS` (full console) and `CONTENT_EDITOR_USER_IDS` (content-editor: `/admin/questions*` only), both comma-separated Clerk user ids. A user in both lists resolves to `admin` (superset). Empty/missing → empty allowlist → all admin routes 403 (fail-closed). Restart API after any change. Parser: `apps/api/src/auth/admin-user-ids.ts`; role-aware guard: `apps/api/src/auth/admin.guard.ts` (+ `require-admin-roles.decorator.ts`).
- API surface (all `@UseGuards(AuthGuard, AdminGuard)`):
  - `GET /admin/me` → `{ ok: true, role: 'admin' | 'content-editor' }` for allowlisted callers (`apps/api/src/admin/admin.controller.ts`); open to both roles so the web console can gate sections
  - `GET /admin/feedback` → paginated product-feedback inbox (same controller; service `FeedbackService.listForAdmin`; optional `status` query filters `pending`/`processed` with the shared find+count filter)
  - `PATCH /admin/feedback/:id/status` → toggle triage status `pending` ↔ `processed` (AdminGuard-protected write path; 404 on bad/missing id, 400 on invalid body)
  - `GET /admin/users` → paginated admin user directory with plan + latest graded `overallBand` (`AdminUsersService`; response includes `universe: clerk|graded`; the Worker returns `registered|graded`)
  - `GET /admin/users/:userId` → single-user profile (legacy API: Clerk + plan/grades; Clerk 404 falls back to Mongo Anonymous profile when essays/grades exist)
  - `GET /admin/users/:userId/submissions` → paginated submission history for target user (shared query helpers with student submissions)
  - `GET /admin/users/:userId/submissions/:submissionId` → read-only essay + grading for target user (includes optional `questionImageUrl` resolved from `writing_questions` when `essay.questionId` is a valid `ObjectId`)
  - `GET /admin/usage-stats` → token/cost aggregates by day/model (`apps/api/src/ai-usage-log/ai-usage-stats.controller.ts`)
  - Writing-question management (first admin **write** path; `apps/api/src/admin/admin-writing-questions.controller.ts` + `.service.ts`): `GET /admin/questions` (paginated list, default excludes `archived`, filter task/type/status/title-search), `GET /admin/questions/:id` (metadata-only read for any status incl. `archived`; 404 on bad/missing id), `POST /admin/questions` (create as `draft`), `PATCH /admin/questions/:id` (edit; recompute `contentHash` on content change, duplicate → 409; changes to `task|type|prompt|imageUrl` return a `cascade` hint that the sample essay went stale), `GET|PATCH /admin/questions/:id/writing-guide|collocations|sample-essay` (cached-read + human-edit of the three AI learning surfaces via `AdminQuestionLearningContentService` — zero AI calls, parser-validated writes, no-op writes keep `generatedAt`, essay writes re-anchor `sourceHash`, GET reports `validity: current|stale|legacy` for parseable caches and 404s only when absent/unparseable), `PATCH /admin/questions/:id/status` (publish/hide/restore), `PATCH /admin/questions/bulk-status` (bulk publish/hide), `DELETE /admin/questions/:id` (soft-delete → `archived`), `POST /admin/questions/upload-image` (multipart R2 upload, replaces the Image URL text field; includes `sourceImageUrl` revert-hazard handling and R2 key sanitization), `POST /admin/questions/:id/remove-watermark` (strip YouPass watermark via OpenAI `gpt-image-2` `images.edit`; lazy-inits on `OPENAI_API_KEY`, so the app boots without the key but the endpoint 500s if it is missing). The public `WritingQuestionsService` stays read-only + `published`-only. Index `{ status: 1, createdAt: -1 }`.
- Web surface: separate shell under `/admin`, `/admin/feedback`, `/admin/users`, `/admin/users/$userId`, `/admin/users/$userId/submissions/$submissionId`, `/admin/questions`, and `/admin/questions/$questionId` (`apps/web/src/routes/admin*`, `admin-shell.tsx` + `admin-sidebar-menu.tsx`). User detail is read-only (no share/comment/email PDF/rewrite); `/admin/questions` is a CRUD console (table + filters + bulk publish/hide + create Dialog + archive) whose pencil navigates to the dedicated edit page `/admin/questions/$questionId` (metadata edit form + three learning-content surface tabs with locked structured editors, separate saves, stale/legacy/spend banners, and one section button that sequentially force-regenerates guide → collocations → sample essay via the existing `POST .../generate-*?force=true` routes; GET/PATCH stay 0 AI; create stays in the Dialog and lands on the new question's edit page). `AdminGate` calls `GET /admin/me` only; 401/403 redirects to product `/questions`; a resolved `content-editor` role redirects non-question admin sections to `/admin/questions` (render-blocked before mount, `replace: true`) and the sidebar filters to the Questions entry via `admin-role-context.ts` + `admin-nav.ts` helpers (`resolveAdminRole` treats a missing/unknown `role` — older API during deploy skew — as `admin` for backward compatibility; the API guard stays the security boundary). Admin has its own left sidebar driven by `admin-nav.ts` (`isAdminNavItemActive`), not the student `AppSidebarMenu`; no admin link in the student sidebar.
- Deploy env documented in [deployment-guide](./deployment-guide.md) and [docker-hub-vps-deploy-runbook](./docker-hub-vps-deploy-runbook.md).

### Deployment Layer

- `apps/api/Dockerfile` builds the contracts package, builds `@writebuddy/api`, and uses `pnpm deploy --filter @writebuddy/api --prod --legacy` for a pruned production image.
- `.github/workflows/deploy-staging.yml` releases `apps/api-worker` and `apps/web` to Staging on every push to `develop` and tags the commit `vX.Y.Z` once Staging serves it. `deploy-production.yml` releases one such tag after approval. Flow and setup: [deployment guide](./deployment-guide.md#staging-and-production-releases).
- `.github/workflows/deploy-api.yml` is manual only and redeploys an existing legacy API image to the VPS: pull the SHA image, confirm the Compose DB name, deploy with a temporary rollback tag, then check `/health` and commit `/version`.
- `deploy/vps-docker-compose.yml` is the production VPS template for the API and MongoDB, and binds the API to `127.0.0.1:${API_HOST_PORT:-9001}:9001`. Payment SSE signaling and leaderboard caching are process-local; do not run multiple API replicas without a replacement cross-process transport.
- `/opt/writebuddy/.env` remains operator-managed and must not be committed.

### Writing Question Importer Layer

- `apps/api/src/writing-question-importer/` contains an internal CLI for local JSON imports.
- `pnpm --filter @writebuddy/api import:writing-questions -- --input <file>` runs dry-run mode.
- `--apply` is required before documents are written.
- Imported documents are forced to `status: "draft"` in MongoDB collection `writing_questions` by default.
- Dry-run parses local files, connects to MongoDB, and counts existing `contentHash` matches without writes or index creation.
- Apply mode creates indexes and performs unordered upserts by deterministic `contentHash`.
- Logs include summary metadata, aggregate counts, and sanitized validation issue paths; prompts, sample answers, raw payloads, and MongoDB URIs are not printed.

### Dev-to-Prod Writing Questions Migration Layer

- `apps/api/src/scripts/migrate-writing-questions-dev-to-prod.ts` is a one-shot operator CLI for copying `writing_questions` records from a dev cluster to prod.
- `pnpm --filter @writebuddy/api migrate:writing-questions-dev-to-prod` defaults to dry-run. Writes require explicit `--apply`, a dual-URI pair (distinct dev/prod hosts), `contentHash` upsert, and a TOCTOU guard. Null/undefined records are skipped.
- Never called by app runtime — operator invocation only.

### Contracts Layer

- `packages/contracts/src/grading-contracts.ts` exports Zod schemas and inferred TypeScript types, including Full Test per-task union responses, word-count warnings, holistic strengths, integer-only generated grading contracts, exact-length generated rewrite paragraphs, and string-compatible public rewrite replay.
- `packages/contracts/src/improved-essay-paragraph-structure.ts` provides the shared canonical four-paragraph join/split boundary.
- `packages/contracts/src/phonetic-contracts.ts` owns the shared pronunciation normalizer/schema used by vocabulary and improved-essay collocation contracts; invalid or empty values fail parsing.
- Generated-output schemas require integer criterion bands; public/replay schemas retain half-band criteria and overall compatibility.
- API request validation imports the contract package.
- The web app imports contract types for API payloads and display labels.

### Styling Layer

- `apps/web/src/styles/index.css` imports fonts, Tailwind, and theme CSS in order.
- `apps/web/src/styles/tailwind.css` configures Tailwind v4 scanning.
- `apps/web/src/styles/theme.css` defines CSS variables, dark mode values, and base element rules.
- `default_shadcn_theme.css` is a reference bundle artifact, not the active runtime theme source.

## Data Flow

1. `/questions` uses React Query to load published writing questions from the API.
2. On API failure, the question selection component shows local fallback cards.
3. User chooses a prompt.
4. `questions.tsx` stores the selected question in Zustand and navigates to `/submit`.
5. `/submit` keeps essay draft sections in component state and runs the task-based countdown in the submit editor; `/submit/custom` shares the same timer behavior.
6. The writing guide panel uses React Query to load per-question guidance, with generic guide fallback on API failure.
7. The collocation panel uses React Query to load per-question collocation groups, with generic fallback on API failure or malformed data.
8. The submit editor background-prefetches eligible sample essays, uses a cache-first toggle path for warm hits, lazily fetches cold misses, renders the answer read-only, and restores the user's draft when model-answer mode is toggled off.
9. `/questions?tab=custom` opens the direct custom checker, and `/submit/custom` remains as the backward-compatible custom submit screen with read-only task/type badges and Back navigation to `/questions?tab=custom`.
10. The custom checker submits typed essays through `POST /grading` or a single uploaded file through `POST /grading/from-file`.
11. Direct empty `/submit/custom` visits redirect to `/questions?tab=custom` before any quota lookup runs.
12. Submit uses a React Query mutation to call `POST /grading` with retry disabled. When time runs out, the submit-now path bypasses the manual 50-word button threshold but still respects sample-answer mode.
13. On success, `submit.tsx` stores displayable grading fields in Zustand and navigates to `/results`.
14. The grading results component renders the latest in-memory result, including word-count warning and optional holistic strengths. When `submissionId` is present, it auto-loads the essay rewrite, improved collocations, upgraded bands, derived upgraded overall band, and word count through `POST /grading/:submissionId/rewrite`, with one manual retry available after the initial failure.
15. `/questions?tab=full-test` opens the random-only Full Test setup tab and persists the selected Task 1 and Task 2 pair.
16. `/full-test` uses the exam-like split layout, persisted live drafts, shared 60-minute timer, Task 1/Task 2 switcher, browser proctor warning/forced-submit boundary, and submit overlay while grading runs.
17. `POST /grading/full-test` returns either a completed dual-result payload or a partial payload when Task 2 fails after Task 1 succeeds; an empty task returns `no_response` and contributes band 0 to the Task 2-weighted Overall calculation.
18. Partial Full Test results persist the display-safe Task 1 result and Task 2 error so the retry path survives a reload.
19. User can move to drills or reset flow for a new question.

## API Data Flow

1. API receives `POST /grading`.
2. Request JSON is parsed and validated by `gradingRequestSchema`.
3. Invalid requests return a `400` payload with validation issues.
4. Valid requests call the grading service. Custom submissions omit `questionId` while regular question submissions carry their real ids.
5. API receives `POST /grading/from-file` with one multipart file and prompt metadata.
6. The controller validates file size, metadata, and extracted text, then calls the same grading service after file extraction.
7. The service validates integer model criteria, derives overall to nearest `0.5`, computes word count/warning metadata, sanitizes optional holistic strengths, stores essay/grading records, and returns the normalized contract-shaped grading response.
8. API receives `POST /grading/full-test` with two essays.
9. The quota guard reads `@QuotaCost(2)` metadata and reserves 2 credits before the controller runs.
10. Empty tasks return `no_response` without AI grading/persistence; Task 1 grading failure releases the reservation, while Task 2 failure returns a partial response and keeps the charge.

## Writing Question Import Flow

1. Operator prepares a local JSON file with an array or `{ records: [...] }`.
2. CLI validates and normalizes Task 1/Task 2 records with API-local Zod schemas.
3. CLI computes deterministic `contentHash` from normalized question identity.
4. Dry-run checks MongoDB for existing hashes and reports counts only.
5. Apply mode ensures indexes and upserts draft-only documents.
6. Public web question reads use only `published` records; importer drafts remain hidden until a publish workflow exists.

## External Dependencies In Use

- Radix UI primitives for form and tab behavior.
- TanStack Router for file-based client routing.
- TanStack React Query for API-backed server state.
- Zustand for memory-only writing-flow state.
- shadcn-style wrappers for reusable controls.
- lucide-react for icons.
- Recharts for charts and progress visuals.
- Grading reports are delivered by server-side auto-email (Cloudflare Email Service) with an in-app deep link; there is no client or server PDF generation.
- Official MongoDB Node driver for API persistence and importer operations.

## Current Architectural Constraints

- A backend boundary exists and is product-integrated, but it is not production-hardened.
- Production grading changes require offline eval evidence and teacher review or an explicit user waiver; the latest calibrated candidate is accepted by exception, not by clean automated gate pass.
- The 2026-07-13 integer-criterion candidate completed 30 private cases with 29 successes, Overall MAE 0.72, Within 0.5 at 51.7%, and one schema failure. This is worse than the prior accepted-by-exception calibration, so production release still requires teacher/product review.
- Every AI text feature uses OpenAI. The writing guide, collocations, sample essays and text rewrites (Task 2, and Task 1 without a verified image) share `OPENAI_API_KEY`, `OPENAI_BASE_URL` and `OPENAI_MODEL` (default `gpt-6-luna`) with grading; there is no separate learning-content key, URL or model, so a key cannot be paired with another provider's URL. `resolveLearningContentRuntime` in `packages/domain` holds this rule for learning content in both APIs and for text rewrites in `apps/api`; the Worker's text rewrites read the same three settings in `grading-rewrite-openai.ts`. Task 1 rewrites with an image in `apps/api` use official OpenAI vision (`resolveVisionRuntime`: `OPENAI_MODEL_TASK1`, then `OPENAI_MODEL`; `OPENAI_VISION_BASE_URL` override; never `OPENAI_BASE_URL`). In `apps/api-worker`, reading a question image and rewriting a Task 1 essay with an image both use `resolveVisionCredentials`: `OPENAI_API_KEY` does follow `OPENAI_BASE_URL`, a dedicated vision key never does. Saved learning content and rewrites do not record the model, so a model change only affects newly generated content. Task 1 learning surfaces depend on an internal `visualInventory` (vision via `OPENAI_MODEL_TASK1` + image bytes). Guide, collocations, and sample essay generate from that text. The field is not on public or admin question DTOs (`writing-questions.service.ts` projection). Task 1 generation fails closed if image bytes are missing or invalid (`task1-visual-inventory.service.ts`). T1 cache invalidation is the inventory hash gate (`hasMatchingTask1VisualStamp`); `GUIDE_SCHEMA_VERSION` stays `2026-08-16-v1` and `COLLOCATION_PROMPT_VERSION` stays `2026-08-15-v1`. The sample-essay key is independently `IELTS_WRITING_FRAMEWORK_VERSION` = `2026-08-18-v1` (lazy miss).
- 2026-08-02 Task 1 teacher-alignment (issue #110): added `COMPARISON_STRUCTURE` (grammaticalRange/major) taxonomy code, overview-quality/body-grouping/timeless-tense prompt guidance, and surfaced `paragraphFeedback` in the UI. Task 1 model upgrade: `OPENAI_MODEL_TASK1=gpt-5.6-luna` is now set in the production VPS env (`/opt/writebuddy/.env`, loaded via the api service `env_file`) and verified live — the model is listed on the configured endpoint and a real Task 1 grade returned valid structured output. Only Task 1 uses it (`resolveModelForTask`); Task 2 stays on `OPENAI_MODEL`. The switch is a runtime env change, reversible by unsetting the var (falls back to `gpt-4o-mini`); if the model ever becomes unavailable, fall back to `gpt-4o`. Note `OPENAI_BASE_URL`/`OPENAI_API_KEY` are shared by both tasks (single client), so pointing Task 1 at a different provider is not possible via `OPENAI_MODEL_TASK1` alone. Calibration: no numeric MAE was measured — only one teacher sample exists (`raw-data/teacher-granding-sample.md`, gitignored) and baseline eval fixtures are Task-2-only, so a Task-1 MAE against the 0.72 baseline remains future work once more Task 1 teacher samples are collected. Behavioral verification (Task 1 grades correctly, comparative errors classifiable as `COMPARISON_STRUCTURE`) passed on prod.
- MongoDB stores draft writing questions, published question records, API grading records, and auth-scoped quota/progress records, but durable history semantics still need hardening.
- No durable essay-history timeline, billing, or public question-bank persistence exists yet; the Full Test browser session and display-safe result state are persisted only for the current demo flow.
- API contracts exist for grading, writing-question, collocation, sample-essay, essay-rewrite, and related payloads.
- Auth is Better Auth between `apps/web` and `apps/api-worker`, and Clerk only on the legacy `apps/api`. The two do not accept each other's sessions, so web and API must be switched and rolled back together; essay rewrite generation now uses the existing tier-aware quota/throttle boundary; no payment boundary exists yet.
- Grading prompt no longer requests `vocabularyEnhancements`; the schema field remains optional for legacy row compatibility only.
- Paragraph feedback data and component are preserved but hidden from the result UI surface.
- File grading exists, but raw uploads are transient only. Images and PDFs go through OpenAI extraction, DOCX goes through `mammoth`, and the path depends on the OpenAI runtime plus tight multipart memory limits.
- API deployment has a Docker Hub/VPS path, and the live VPS cutover is now compose-managed with loopback-only API exposure; production secrets, Docker Hub pull access, domain, HTTPS, and post-deploy cleanup still remain operator responsibilities.

## Design Tradeoffs

- The current design optimizes for demo clarity over data realism.
- Local fallback questions and guides keep the writing flow inspectable when the API is unavailable.
- Full Test reuses the existing grading and quota boundary instead of introducing a separate scoring service.
- Static progress and plan screens reduce implementation complexity, but they should not be mistaken for live analytics or billing.

## Open Questions

- Should the current API grading path become the production boundary after hardening?
- Should selected question or draft essay survive reload once durable history exists?
- Should Full Test remain a browser-persisted demo flow or become a durable exam session?
- Should static demo modules become data-driven once a backend exists?
