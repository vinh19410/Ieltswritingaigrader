# Project Roadmap

Last updated: 2026-07-28

## Brand

**WriteBuddy** — "AI-powered IELTS writing feedback, instantly"

## Status

Current state: prototype with monorepo groundwork complete; official workspace release **v0.0.33**. Rebranding to WriteBuddy in progress. Frontend prototype cleanup includes sidebar shell, question-first writing flow, direct custom checker on `/questions?tab=custom`, URL-backed sections (TanStack Router), TanStack Query + Zustand state, Clerk auth, Full Test demo (exam-like split UI + client proctoring), standalone task countdown, model-answer sample essays, collocation suggestions, product device guard, typed/file custom grading, sharing/comments, grading report auto-email (deep link; no PDF), admin users directory, Task 1 severity badges, and global product-feedback FAB.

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

The API has a Docker Hub/VPS path with `linux/amd64` images and loopback-only Caddy ingress. Pushes to `main` publish immutable SHA images and auto-deploy that SHA when `PRODUCTION_MONGODB_DB_NAME` is set (DB confirm, rollback-tagged binary swap, `/health` + `/version` only). Vocabulary migration and sample-framework prewarm/activate stay outside deploy as operator/runbook steps. `workflow_dispatch` remains for redeploying a published SHA. Remaining launch-prep infra: VPS pull-auth/rate-limit hardening if desired, GitHub production environment protection, old manual container cleanup, leftover Redis container cleanup if present, authenticated rewrite smoke automation, observability. Latest `gpt-4o-mini` timeout-60 calibration remains accepted-by-exception, not a clean automated gate pass. Durable Full Test history still incomplete. Do not scale API replicas without a cross-process payment/leaderboard transport.

## Roadmap

| Phase | Status | Goal |
| --- | --- | --- |
| 1. Documentation baseline | Done | Capture current repo reality in docs |
| 2. Workspace groundwork | Done | Move to pnpm/Turborepo with web, API, and contracts workspaces |
| 3. Prototype cleanup | In Progress | Reduce obvious tech debt in the frontend bundle, including the custom checker textarea + file upload flow |
| 3a. Draft question-bank importer | Done | Import local writing-question exports into MongoDB Atlas as draft-only records |
| 3b. Email lead capture | Done | Capture user emails via post-grading modal and quota-blocked inline form |
| 3c. Full Test mode | Done | Add the random-only fullscreen 60-minute two-task mock exam flow |
| 4. Real grading service | In Progress | Harden API grading and make it production-ready |
| 5. Data model and history | Pending | Store essays, scores, and progress over time |
| 6. Auth and account flows | Pending | Production-harden the existing Clerk identity and account-scoped progress/history boundaries |
| 7. Pricing and billing | Pending | Wire plan selection to a payment flow |
| 8. Teacher workflow | Pending | Support educator-facing review and cohort features |
| 9. Production launch prep | In Progress | Keep verified Docker Hub/VPS API deploy stable, then add observability, QA gates, and cleanup |
| 10. Brand and marketing | In Progress | WriteBuddy brand, landing page, social presence |
| 11. Public launch | Pending | Beta + public launch in Vietnam market |

## Near-Term Priorities

- Integrate email leads with marketing automation or CRM backend for nurture sequences.
- Decide whether the Full Test flow stays demo-only or becomes the next persisted learning workflow.
- Sample public GETs are cache-only (v0.0.28); run operator prewarm/activate from the runbook when a new framework version ships (not inside the deploy job).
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
- Add persistence for essay history and progress.
- Replace static drill and pricing content with data-backed content.
- Build the review/publish workflow for imported draft question-bank data.
- Add web deployment and preview-environment documentation once a target platform exists.
- Build SEO content pipeline (Vietnamese IELTS writing tips blog).
- Establish KOL/KOC partnerships with IELTS teachers in Vietnam.
- Launch referral program after initial traction.

## Success Signals

- The README matches the actual setup commands.
- Docs stay aligned with the live codebase.
- A real grading flow can be introduced through the API/contracts boundary without rewriting the whole app shell.
- Full Test can be expanded from the current demo flow without changing the contract boundary again.
- Draft question imports can be verified and deduped before any future publish flow.
- The product story becomes honest about which parts are live and which are demo-only.

## Risks

- API-backed grading may be mistaken for production-ready behavior.
- A large prototype cleanup could drift into unnecessary scope.
- Full Test may be mistaken for durable user history even though its browser state is still session-bound.
- Sample public path is cache-only, but incomplete prewarm/activate still leaves cold misses for users until operators run the framework command.
- The API grading path could be mistaken for hardened production grading if docs and route messages drift.
- Grading model decisions could be made from synthetic smoke data instead of private teacher-scored eval metrics.
- Prompt calibration was accepted by exception despite failed score/quote gates; release work must keep those caveats visible.
- Draft imported content could be mistaken as rights-cleared or public if future UI work skips a review/publish gate.

## Open Questions

- Should selected question and draft essay state remain memory-only until durable history exists?
- Is the priority hardening backend grading, adding automated UI tests, or polishing frontend demo behavior?
- Should Full Test persist its selected pair and results durably after the demo phase?
- Should the current pricing and teacher views remain in scope if the product stays learner-only?
