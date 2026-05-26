# Project Roadmap

Last updated: 2026-05-26

## Status

Current state: prototype initialization and monorepo groundwork complete. Frontend prototype cleanup includes the sidebar shell, question-first writing flow, internal submit/results routes, and URL-backed app sections through TanStack Router. Product grading remains mock-only. An internal API CLI can import local writing-question JSON into MongoDB Atlas as draft-only records, but the web app does not consume it yet.

## Roadmap

| Phase | Status | Goal |
| --- | --- | --- |
| 1. Documentation baseline | Done | Capture current repo reality in docs |
| 2. Workspace groundwork | Done | Move to pnpm/Turborepo with web, API, and contracts workspaces |
| 3. Prototype cleanup | In Progress | Reduce obvious tech debt in the frontend bundle |
| 3a. Draft question-bank importer | Done | Import local writing-question exports into MongoDB Atlas as draft-only records |
| 4. Real grading service | Pending | Replace mock grading with a real implementation |
| 5. Data model and history | Pending | Store essays, scores, and progress over time |
| 6. Auth and account flows | Pending | Add user identity and saved progress |
| 7. Pricing and billing | Pending | Wire plan selection to a payment flow |
| 8. Teacher workflow | Pending | Support educator-facing review and cohort features |
| 9. Production launch prep | Pending | Add deploy, observability, and QA gates |

## Near-Term Priorities

- Decide whether the placeholder API becomes the real grading boundary next.
- Run user-provided writing-question exports through dry-run before any Atlas apply.
- Confirm redistribution rights before any imported sample answer or source prompt can become public.
- Keep root build and typecheck commands passing before future feature work.
- Trim obvious dead ends in the UI copy, such as upload affordances without upload handling.
- Continue separating app shell UI, question selection, and feature views when frontend cleanup touches large files.
- Decide whether transient route state should become persisted essay history.

## Longer-Term Priorities

- Convert grading to deterministic, testable logic.
- Add persistence for essay history and progress.
- Replace static drill and pricing content with data-backed content.
- Decide when static web questions should read from reviewed/published question-bank data.
- Add deployment and CI documentation once a target platform exists.

## Success Signals

- The README matches the actual setup commands.
- Docs stay aligned with the live codebase.
- A real grading flow can be introduced through the API/contracts boundary without rewriting the whole app shell.
- Draft question imports can be verified and deduped before any future publish flow.
- The product story becomes honest about which parts are live and which are demo-only.

## Risks

- Mock behavior may be mistaken for real product behavior.
- A large prototype cleanup could drift into unnecessary scope.
- The API scaffold could be mistaken for real grading if docs and route messages drift.
- Draft imported content could be mistaken as rights-cleared or public if future UI work skips a review/publish gate.

## Open Questions

- Should the next phase wire the web app to `apps/api`, or keep the API scaffold isolated until grading logic exists?
- Is the priority a backend prototype, a polished frontend demo, or both?
- Should the current pricing and teacher views remain in scope if the product stays learner-only?
