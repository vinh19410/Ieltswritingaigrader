# Project Roadmap

Last updated: 2026-05-23

## Status

Current state: prototype initialization complete, productization not started.

## Roadmap

| Phase | Status | Goal |
| --- | --- | --- |
| 1. Documentation baseline | Done | Capture current repo reality in docs |
| 2. Prototype cleanup | Pending | Reduce obvious tech debt in the frontend bundle |
| 3. Real grading service | Pending | Replace mock grading with a real implementation |
| 4. Data model and history | Pending | Store essays, scores, and progress over time |
| 5. Auth and account flows | Pending | Add user identity and saved progress |
| 6. Pricing and billing | Pending | Wire plan selection to a payment flow |
| 7. Teacher workflow | Pending | Support educator-facing review and cohort features |
| 8. Production launch prep | Pending | Add deploy, observability, and QA gates |

## Near-Term Priorities

- Decide whether the app remains a mock demo or moves toward a backend-backed product.
- Standardize the package manager.
- Add at least one verification command before any future feature work.
- Trim obvious dead ends in the UI copy, such as upload affordances without upload handling.

## Longer-Term Priorities

- Convert grading to deterministic, testable logic.
- Add persistence for essay history and progress.
- Replace static drill and pricing content with data-backed content.
- Add deployment and CI documentation once a target platform exists.

## Success Signals

- The README matches the actual setup commands.
- Docs stay aligned with the live codebase.
- A real grading flow can be introduced without rewriting the whole app shell.
- The product story becomes honest about which parts are live and which are demo-only.

## Risks

- Mock behavior may be mistaken for real product behavior.
- Package-manager ambiguity can fragment setup instructions.
- A large prototype cleanup could drift into unnecessary scope.

## Open Questions

- Which roadmap phase should be tackled first after docs work?
- Is the priority a backend prototype, a polished frontend demo, or both?
- Should the current pricing and teacher views remain in scope if the product stays learner-only?
