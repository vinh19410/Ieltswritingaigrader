# Agent-friendly UI selectors

The main learner flow (question selection -> essay submission -> grading results, plus the
app sidebar) exposes stable, documented hooks so browser-driving AI agents and E2E tests
can operate the UI without relying on CSS classes, visual position, or hover.

## Conventions

- `data-testid` — stable element identity. Never derived from translated text. Renaming one
  is a breaking change for agents/tests; update this file in the same PR.
- `data-agent-state` — the current state of a region, as a short kebab-case token.
- Other `data-*` attributes expose values that are otherwise only visible as styled text
  (scores, word counts, remaining time, ids).
- Prefer native semantics first: real `<button>`/`<label>`, `aria-pressed` on toggle filters,
  `aria-current="page"` on the active nav item, `role="status"`/`role="alert"` for async state,
  `role="progressbar"`/`role="timer"` for live values. Radix tabs already expose
  `role="tab"` + `data-state="active|inactive"`.
- No primary action is hover- or drag-only. Resizable panels are optional layout; every panel
  is readable at its default size.

## Sidebar (`app-sidebar-menu.tsx`)

| Selector | Notes |
| --- | --- |
| `nav[data-testid=app-sidebar-nav]` | Primary navigation landmark |
| `[data-testid=nav-item][data-nav-value=questions\|full-test\|submissions\|tracking]` | `aria-current="page"` when active |
| `[data-testid=sidebar-upgrade-link]` | Only for free users when paywall is enabled |
| `[data-testid=sidebar-current-band]` | `data-band` |
| `[data-testid=sidebar-quota]` | `data-remaining`, `data-total` |

## Question selection (`question-selection.tsx`)

| Selector | Notes |
| --- | --- |
| `[data-testid=question-selection]` | `data-active-tab=task1\|task2\|full-test\|custom` |
| `[data-testid=question-tab][data-tab-value=...]` | Radix tab, `data-state=active` when selected |
| `[data-testid=question-type-filter][data-filter-value=all\|<type>]` | `aria-pressed` reflects selection |
| `[data-testid=question-list]` | `data-agent-state=loading\|error\|empty\|ready`, `data-total` |
| `[data-testid=question-card]` | `data-question-id`, `data-question-task`, `data-question-type` |
| `[data-testid=pagination-prev]`, `[data-testid=pagination-next]` | Disabled at bounds; `[data-testid=question-pagination]` has `data-current-page`, `data-total-pages` |

## Essay submission (`EssaySubmission.tsx`, `structured-essay-form.tsx`, `writing-timer.tsx`)

| Selector | Notes |
| --- | --- |
| `[data-testid=essay-editor]` | `data-agent-state=editing\|loading-sample\|sample\|grading`, `data-question-id`, `data-task`, `aria-busy` while grading |
| `[data-testid=essay-section][data-section-id=introduction\|overview\|body1\|body2\|conclusion]` | Textarea with `<label>`; `data-word-count` |
| `[data-testid=essay-total-words]` | `data-word-count` |
| `[data-testid=essay-word-count]` | Toolbar count, `data-word-count`, `data-min-words` |
| `[data-testid=essay-submit-button]` | `data-disabled-reason=grading\|sample-mode\|missing-question\|below-min-words` when disabled |
| `[data-testid=sample-mode-switch]` | `role=switch`, `aria-checked` |
| `[data-testid=writing-timer]` | `role=timer`, `data-remaining-seconds`, `data-agent-state=running\|warning\|expired` |
| `[data-testid=time-up-dialog]` | Buttons `time-up-continue`, `time-up-submit` |
| `[data-testid=grading-overlay]` | `data-agent-state=grading\|overdue`, `data-grading-phase`, progress bar `role=progressbar` |

## Grading results (`GradingResults.tsx` and sections)

| Selector | Notes |
| --- | --- |
| `[data-testid=grading-results]` | `data-agent-state=ready`, `data-submission-id`, `data-overall-band`, `data-variant`, `data-active-criterion-tab` |
| `[data-testid=results-header]` | Buttons `results-share`, `results-revise-button`, `results-new-essay-button` |
| `[data-testid=overall-band]` | `data-band` |
| `[data-testid=criterion-score][data-criterion=...]` | `data-band` |
| `[data-testid=criterion-tab][data-criterion-tab=taskResponse\|coherence\|lexical\|grammar]` | `data-error-count` |
| `[data-testid=criterion-detail][data-criterion=...]` | `data-band` |

## Typical agent flow

1. Click `nav-item[data-nav-value=questions]`.
2. Click `question-tab[data-tab-value=task2]`, optionally a `question-type-filter`.
3. Wait for `question-list[data-agent-state=ready]`, click a `question-card`.
4. Fill each `essay-section` textarea; check `essay-submit-button` has no `data-disabled-reason`.
5. Click submit; wait for `grading-overlay` to disappear and `grading-results[data-agent-state=ready]`.
6. Read `data-overall-band` and each `criterion-score[data-band]`.
