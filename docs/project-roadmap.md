# Project Roadmap

Last updated: 2026-07-21

## Brand

**WriteBuddy** — "AI-powered IELTS writing feedback, instantly"

## Status

Current state: prototype with monorepo groundwork complete. Rebranding to WriteBuddy in progress. Frontend prototype cleanup includes sidebar shell, question-first writing flow, direct custom checker on `/questions?tab=custom`, backward-compatible custom-question submit metadata on `/submit/custom`, URL-backed app sections through TanStack Router, TanStack Query for API state, Zustand for transient writing-flow state, Clerk-backed auth, a random-only Full Test demo flow with fullscreen session/results routes, browser-persisted display-safe Full Test results/errors, an exam-like split Full Test session UI with read-only prompt pane, optional Task 1 image preview, full-height essay textarea, task switcher, and Submit All action, a standalone task-based submit countdown on `/submit/$questionId` and `/submit/custom`, submit-page model-answer plus Vietnamese-meaning collocation suggestions for real selected prompts, product-only phone/tablet device guard, and a direct custom checker that now uses one essay textarea, a single image/PDF/DOCX upload, and typed or file grading paths. Saved submission detail can replay optional `subCriteria` after refresh when present (paragraph feedback is hidden from result UI display). Grading results now dedupe aligned inline errors, use criterion-colored controlled tabs, select the matching criterion tab from essay highlights/error list clicks, and use the `lg` split for tablet landscape. The rewrite section now auto-loads when `submissionId` exists, displaying a full essay rewrite, 10 improved collocation phrases with inline highlighting, 4 upgraded criterion bands, derived upgraded overall band, and word count for fresh and complete cached rewrites. Email lead capture integrated: modal trigger post-grading, inline form on quota-blocked view. The grading prompt no longer requests `vocabularyEnhancements`; new grades do not produce vocabulary sections, and inline corrections are requested as complete contextual sentences. The web app calls the NestJS API for published questions, writing guides, collocations, sample essays, grading, email signup, Full Test grading, and quota-guarded essay rewrites with improved collocations/upgraded score metadata. The API now has a verified Docker Hub to VPS deploy path: the latest `Deploy API` GitHub Actions run succeeded on 2026-07-03 for commit `e19ef786a92299a8ce49c05f7465dded3897b5c7`, Docker Hub `latest` and SHA tags include `linux/amd64` and `linux/arm64`, Caddy public health returns healthy, and direct public `9001` stays closed. Remaining launch-prep infra work is VPS pull-auth/rate-limit hardening if desired, GitHub production environment protection, old manual container cleanup, deeper smoke coverage, and observability. The latest `gpt-4o-mini` timeout-60 calibration plan is complete by user exception plus IELTS teacher approval assumption despite failed score/quote gates; it is not a production rollout. Durable user-facing essay history is still incomplete. Marketing documentation initialized.

The 2026-07-21 release candidate also adds authenticated submission sharing/comments, browser-only Full Test proctor warnings and forced submit, deterministic word-count warnings, optional holistic strengths, official Task 2-weighted Full Test Overall, `no_response` task handling, a pre-publish `test:ci` deployment gate, owner client-side Export PDF (HTML print capture via `html2canvas-pro` + `jspdf`; single + combined Full Test; hidden on shared/readOnly), Task 1/Task 2 grading-prompt feedback enrichment plus improved-essay Task 2 body framework, and a share-dialog action-button overflow fix for long VI labels.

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
- Decide whether sample essay generation needs first-request concurrency control before production traffic.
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
- Sample essay first generation may issue duplicate AI calls under concurrent cache misses until a locking strategy exists.
- The API grading path could be mistaken for hardened production grading if docs and route messages drift.
- Grading model decisions could be made from synthetic smoke data instead of private teacher-scored eval metrics.
- Prompt calibration was accepted by exception despite failed score/quote gates; release work must keep those caveats visible.
- Draft imported content could be mistaken as rights-cleared or public if future UI work skips a review/publish gate.

## Open Questions

- Should selected question and draft essay state remain memory-only until durable history exists?
- Is the priority hardening backend grading, adding automated UI tests, or polishing frontend demo behavior?
- Should Full Test persist its selected pair and results durably after the demo phase?
- Should the current pricing and teacher views remain in scope if the product stays learner-only?
