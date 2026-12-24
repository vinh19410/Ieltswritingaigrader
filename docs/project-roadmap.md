# Project Roadmap

Last updated: 2026-10-01

## Brand

**WriteBuddy** — "AI-powered IELTS writing feedback, instantly"

## Status

Current state: monorepo with three apps (web, API, blog) plus shared contracts; official workspace release **v0.0.59**. Rebranding to WriteBuddy is largely done (brand name, domain `writebuddy.io.vn`, Astro SEO blog live). Product surface includes sidebar shell, question-first writing flow, direct custom checker on `/questions?tab=custom`, URL-backed sections (TanStack Router), TanStack Query + Zustand state, Better Auth sign-in (web + `apps/api-worker`; the legacy VPS API that still serves production uses Clerk), Full Test (exam-like split UI + client proctoring), standalone task countdown, model-answer sample essays, collocation suggestions, product device guard, typed/file custom grading, sharing/comments, grading report auto-email (deep link; no PDF), admin ops console + users directory + question CRUD + watermark removal + question image upload + generate/review of learning surfaces before publish, Task 1 severity badges, data-grounded Task 1 body-paragraph comments, zoomable question-image lightbox, global product-feedback FAB, durable submission history + progress tracking, leaderboard, onboarding entry test, user settings, and a live paid subscription flow (Sepay VietQR checkout + quota tiers).

**Shipped in v0.0.50 (guide language + T1 inventory + T2 templates):**

- Writing-guide English leak: `checkGuideTeacherLanguage` on generate + admin PATCH only; no parse-on-read; no `GUIDE_SCHEMA_VERSION` bump; student chrome labels VI (issue #225 / PR #227).
- Task 1 visual inventory: one luna vision persisted as `writing_questions.visualInventory`; G/C/E still Flash from inventory text; official DeepSeek stays text-only; T1 HIT requires matching inventory hash; invalid/missing image fail-closed (issue #228 / PR #229).
- Task 2 sample templates + cohesion: closed teacher template/role set; cohesion functions in the prompt (no fail-closed token lint); `IELTS_WRITING_FRAMEWORK_VERSION` = `2026-08-18-v1` lazy GET miss; no fleet prewarm (issue #226 / PR #230).

**Shipped in v0.0.48 (admin QC + learning-content model isolation):**

- Admin questions list shows `submissionCount` (issue #214 / PR #215).
- Dedicated `/admin/questions/$questionId` edit page; `GET|PATCH` learning surfaces are zero-AI (issue #216 / PR #217).
- Draft generate/review of writing-guide, collocations, and sample essay before publish (`POST /admin/questions/:id/generate-*`; issue #196 / PR #219).
- One section button sequentially force-regenerates G→C→E (issue #220 / PR #221).
- Learning surfaces isolated on `LEARNING_CONTENT_MODEL` (code default `deepseek-v4-flash`); grading stays on `OPENAI_MODEL` / `OPENAI_MODEL_TASK1` (issue #222 / PR #223). Pin luna on the VPS before this image if `/v1/models` is not confirmed.

**Shipped in v0.0.47 (parse-on-read caches):**

- Cached Task 2 guides/samples re-validate on read (issue #210 / PR #212). See [system-architecture](./system-architecture.md).

**Shipped in v0.0.45–v0.0.46 (Task 1 overview convention + iPad guide label wrap):**

- Task 1 overview is now taught and generated as 2–3 qualitative sentences with no specific figures (years/age-bands allowlisted); enforced fail-closed by the structure-validator rule `overview_specific_figures` + `ielts-writing-overview-figure-lint.ts` across sample essays, rewrites, and the guide prompt; grading does not deduct Task Achievement solely because a learner's overview keeps figures. `GUIDE_SCHEMA_VERSION` and `IELTS_WRITING_FRAMEWORK_VERSION` bumped to `2026-08-16-v1` for lazy cache regeneration, and the public Task 1 sample GET serves a fallback only when its own overview is figure-clean, else 503 (issue #209 / PR #211).
- Writing-guide panel labels wrap on iPad narrow 3-column panes: label/hint pairs stack below a 272px pane width via the named container query `@container/guide` and row out above it; desktop unchanged (issue #207 / PR #208).

**Shipped in v0.0.41 (logic anchoring + guide/sample-essay quality):**

- Task 2 logic analysis anchored to the learner's essay: `logicAnalysis` entries gained optional `essayQuote`/`whatChanged`/`whyClearer`; the web renders a "Câu trong bài" blockquote + change lines (issue #189 / PR #192).
- Task 1 improved-essay academic report vocabulary guidance (prompt-only; issue #188 / PR #190).
- Writing guide redesign: no embedded collocations, academic register rules, bold main ideas; `GUIDE_SCHEMA_VERSION` bumped to `2026-08-14-v2` for lazy cache regeneration (issue #191 / PR #193).
- Task 2 teacher scaffold with versioned `writingGuide` cache + operator prewarm CLI `prewarm:writing-guide` with p-limit batch concurrency (issue #185 / PRs #186 and #187).
- Lazy sample-essay generation on first public GET (anchored to cached guide + collocations, deduped, legacy fallback); `sample_essay_framework_config` activation removed — prewarm is an optional warm-cache tool.

**Shipped in v0.0.38 (grading hotfix):**

- Restore Logic Analysis visibility for historical Task 2 submissions: section now emits a localized empty-state placeholder when `logicAnalysis` is missing/empty on records graded before the v0.0.36 redesign, so historical timeline cards render coherently instead of an empty section (issue #178 / PR #179).

**Shipped in v0.0.37 (grading reliability):**

- Cap Task 2 rewrite alignment payload at 3 sentence corrections (severity-ranked) + 2 reasoning chains to prevent `word_over_max` on the 300-word rewrite ceiling; full lists remain stored + UI-rendered, only the prompt-builder alignment slice is capped (PR #176).

**Shipped in v0.0.36 (logic redesign + admin tooling):**

- Logic Analysis redesign: Task 2 grading emits structured `logicAnalysis` with an eight-label `flawType` taxonomy; web renders a 3-column logic table (issue #170 / PR #174).
- Admin watermark removal via GPT Image 2 (`POST /admin/questions/:id/remove-watermark`; issue #163 / PR #164).
- Admin question image upload to R2, replacing the Image URL text field (`POST /admin/questions/upload-image`; issue #161 / PR #165/#166).
- Dev-to-prod writing-questions migration script, dry-run default with `--apply` gate (issue #167 / PR #168).
- Task 2 rewrite reliability: repair mapper recentered on structure-issue codes; `paragraphFeedback` dropped from Task 2 (#169/#172/#173).

**Shipped in v0.0.34–v0.0.35 (grading calibration):**

- v0.0.35: show all error severities on low-band essays (issue #118 removed the band filter).
- v0.0.34: raised inline error target to ~10 with an anti-fabrication guard (issue #115).
- Task 1 grading aligned with teacher feedback; `gpt-5.6-luna` recorded live for Task 1 via `OPENAI_MODEL_TASK1` (issue #110).

**Shipped in v0.0.33 (maintainer-facing):**

- API deploy job slimmed to binary swap only (`/health` + `/version`); migration and sample prewarm stay operator/runbook.
- Runbook requires pausing auto-deploy during vocabulary migration maintenance.

**Shipped in v0.0.32 (maintainer-facing):**

- Redis removed from API runtime; payment SSE + leaderboard cache are process-local (single-replica boundary).
- Compose Redis / `REDIS_URL` removed from active runtime.
- Auto-deploy production after successful `main` publish when `PRODUCTION_MONGODB_DB_NAME` is set.

**Previously in v0.0.31:**

- Task 1 error severity taxonomy + enforced rewrite feedback + UI badges.
- Grading PDF pipeline removed; server auto-email with submission deep-link. Requires `WEB_APP_ORIGIN`.
- Admin users list with overall band + read-only user detail/history.
- Teacher framing UX, rewrite reliability, grading loading/email polish.

The API has a Docker Hub/VPS path with `linux/amd64` images and loopback-only Caddy ingress. Pushes to `main` publish immutable SHA images and auto-deploy that SHA when `PRODUCTION_MONGODB_DB_NAME` is set (DB confirm, rollback-tagged binary swap, `/health` + `/version` only). Vocabulary migration and sample-framework prewarm stay outside deploy as operator/runbook steps. `workflow_dispatch` remains for redeploying a published SHA. The web and blog apps deploy to Cloudflare Pages (`pnpm run deploy:web` / `deploy:blog` via Wrangler). Remaining launch-prep infra: VPS pull-auth/rate-limit hardening if desired, GitHub production environment protection, old manual container cleanup, authenticated rewrite smoke automation, observability. Task 1 grading now runs `gpt-5.6-luna` (via `OPENAI_MODEL_TASK1`); the default `OPENAI_MODEL` remains `gpt-4o-mini` and its timeout-60 calibration is still accepted-by-exception rather than a clean automated gate pass. Durable Full Test history still incomplete (Full Test state stays browser-persisted). Do not scale API replicas without a cross-process payment/leaderboard transport (payment SSE + leaderboard cache are process-local after Redis removal).

## Roadmap

| Phase | Status | Goal |
| --- | --- | --- |
| 1. Documentation baseline | Done | Capture current repo reality in docs |
| 2. Workspace groundwork | Done | Move to pnpm/Turborepo with web, API, and contracts workspaces |
| 3. Prototype cleanup | In Progress | Reduce obvious tech debt in the frontend bundle, including the custom checker textarea + file upload flow |
| 3a. Draft question-bank importer | Done | Import local writing-question exports into MongoDB Atlas as draft-only records |
| 3b. Email lead capture | Done | Capture user emails via post-grading modal and quota-blocked inline form |
| 3c. Full Test mode | Done | Add the random-only fullscreen 60-minute two-task mock exam flow |
| 4. Real grading service | In Progress | API grading live (`gpt-5.6-luna` Task 1); eval harness + gates exist; full production-grade acceptance still open |
| 5. Data model and history | In Progress | Durable submission history + API-backed progress tracking live; full learning-history timeline and durable Full Test history still incomplete |
| 6. Auth and account flows | In Progress | Account-scoped submissions/quota/progress, admin users directory, onboarding entry test all live on Clerk. The move to Better Auth is coded on `feat/better-auth`; browser acceptance on Staging and the production cutover remain ([plan](../plans/261224-0510-clerk-to-better-auth/plan.md)) |
| 7. Pricing and billing | In Progress | Live Sepay VietQR checkout: `POST /payment/orders` + SSE status stream + webhook, subscription tiers with auto-renew + cron lifecycle, quota guard; pricing content and B2B tiers still to finalize |
| 8. Teacher workflow | Pending | Support educator-facing review and cohort features |
| 9. Production launch prep | In Progress | Docker Hub/VPS API auto-deploy stable; web served by the Cloudflare Worker `write-buddy`, blog deployed with `deploy:blog` to Cloudflare Pages; observability, QA gates, and cleanup remain |
| 10. Brand and marketing | In Progress | WriteBuddy brand + domain done; Astro SEO blog live (10 posts); landing page live; social presence ongoing |
| 11. Public launch | Pending | Beta + public launch in Vietnam market |

## Near-Term Priorities

- Integrate email leads with marketing automation or CRM backend for nurture sequences.
- Decide whether the Full Test flow stays demo-only or becomes the next persisted learning workflow.
- Sample public GETs lazily generate on first access (v0.0.41); operator prewarm (`prewarm:sample-essay-framework`) is an optional warm-cache tool when a new framework version ships (not inside the deploy job).
- Add focused tests for the Full Test split-session layout, task switcher, and responsive resizable panes.
- Add focused tests for collocation cache validation, random-only Full Test fallback branches, direct custom checker textarea/upload routing, file extraction failure handling, and web fallback rendering.
- Add route-level/DOM integration coverage for product device guard and result annotation tab selection once a browser/component test harness exists.
- Monitor grading invalid-output diagnostics before deciding on deeper grader architecture changes.
- Monitor broader live/eval grading variance for enriched feedback while keeping quote-alignment diagnostics under watch.
- Decide whether to authenticate VPS Docker pulls even while the Docker Hub repo is public, to reduce rate-limit risk.
- Add GitHub `environment: production` protection after confirming the target environment and scoped secrets/variables.
- Finish the VPS cleanup window for the old manual container after rollback approval.
- Stabilize the importer test command, which currently exits 0 without running any tests.
- Create a narrow release plan if the accepted-by-exception timeout-60 grading calibration should ship.
- Decide whether the current API grading path becomes the production grading boundary after release planning.
- Run user-provided writing-question exports through dry-run before any Atlas apply.
- Confirm redistribution rights before any imported sample answer or source prompt can become public.
- Keep root build and typecheck commands passing before future feature work.
- Continue separating app shell UI, question selection, and feature views when frontend cleanup touches large files.
- Decide whether transient route state should become persisted essay history.
- Add automated coverage for question/guide fallback branches and flow reset behavior.

## Marketing Milestones (Target: July-August 2026)

| Week | Milestone |
|------|-----------|
| W1-2 (June) | Brand finalization — logo, accent color, domain registration |
| W3-4 (June) | Landing page + waitlist + social profiles (Facebook, TikTok, YouTube) |
| W5-6 (July) | Beta launch — invite-only, collect feedback from IELTS learners |
| W7-8 (July-Aug) | Public launch — content marketing push, Facebook group seeding |

## Longer-Term Priorities

- Make grading deterministic enough for automated regression tests.
- Decide whether Full Test submissions should become durable history or stay browser-persisted demo state.
- Replace static drill content with data-backed content (essay history + progress persistence already live).
- Document the web/blog preview-environment workflow, and settle the web deploy target: `deploy:web` (Pages `writebuddy`) and `apps/web/wrangler.toml` (Worker `writebuddy`) both differ from the production Worker `write-buddy`.
- Grow the SEO content pipeline (Astro Vietnamese IELTS blog is live with an initial post set).
- Establish KOL/KOC partnerships with IELTS teachers in Vietnam.
- Launch referral program after initial traction.

## Success Signals

- The README matches the actual setup commands.
- Docs stay aligned with the live codebase.
- A real grading flow can be introduced through the API/contracts boundary without rewriting the whole app shell.
- Full Test can be expanded from the current demo flow without changing the contract boundary again.
- Admin generate/review of imported drafts is live; publish remains an explicit status change.
- The product story becomes honest about which parts are live and which are demo-only.

## Risks

- API-backed grading may be mistaken for production-ready behavior.
- A large prototype cleanup could drift into unnecessary scope.
- Full Test may be mistaken for durable user history even though its browser state is still session-bound.
- Sample public path lazily generates on first access, so the first reader of a question pays generation latency (and a paid AI run) unless the operator prewarms. Task 2 may fall back to the legacy essay or 503; Task 1 rethrows (503), including invalid/missing image. This release must **not** fleet-prewarm — see [deployment-guide](./deployment-guide.md#sample-essay-framework-rollout).
- The API grading path could be mistaken for hardened production grading if docs and route messages drift.
- Grading model decisions could be made from synthetic smoke data instead of private teacher-scored eval metrics.
- Prompt calibration was accepted by exception despite failed score/quote gates; release work must keep those caveats visible.
- Draft imported content could be mistaken as rights-cleared or public if future UI work skips a review/publish gate.

## Open Questions

- Should selected question and draft essay state remain memory-only until durable history exists?
- Is the priority hardening backend grading, adding automated UI tests, or polishing frontend demo behavior?
- Should Full Test persist its selected pair and results durably after the demo phase?
- Should the current pricing and teacher views remain in scope if the product stays learner-only?
