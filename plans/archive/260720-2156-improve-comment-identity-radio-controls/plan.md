---
title: "Improve comment identity radio controls"
description: "Make comment identity choices visible, full-target, keyboard-clear option cards without changing comment behavior."
status: completed
priority: P2
effort: "2h"
issue: 34
branch: develop
tags: [bugfix, frontend, accessibility]
blockedBy: []
blocks: []
created: 2026-07-20
---

# Improve comment identity radio controls

## Overview

Improve the shared-comment identity selector shown in GitHub issue [#34](https://github.com/vinh19410/Ieltswritingaigrader/issues/34). Replace the tiny, low-contrast radio presentation with two responsive option cards whose whole surface is clickable. Preserve Radix RadioGroup semantics, the anonymous default, current i18n copy, and API payloads.

Related feature: [#31](https://github.com/vinh19410/Ieltswritingaigrader/issues/31).

## Scope

- Style only the identity selector in `SharedCommentsSection`.
- Use existing theme tokens and Radix primitives; add no dependency.
- Do not change identity rules, comment mutations, contracts, or backend.
- Avoid a shared primitive change unless local classes cannot express the states.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Implement accessible identity option cards](./phase-01-start.md) | Completed |
| 2 | [Validate interaction and accessibility](./phase-02-validate-interaction-and-accessibility.md) | Completed |

## Dependencies

- Existing shared-comments UI from merged PR #32.
- Existing `RadioGroup`, `RadioGroupItem`, `Label`, and theme tokens.

## Acceptance Criteria

- [x] Selected and unselected choices remain obvious in light and dark themes.
- [x] Entire option card selects the corresponding identity mode; target height at least 44px.
- [x] Tab focus, arrow-key navigation, focus-visible ring, and screen-reader radio semantics remain intact.
- [x] Layout stacks on narrow shared-route screens and uses balanced columns when space allows.
- [x] Anonymous remains default; submitted `identityMode` behavior is unchanged.
- [x] Web typecheck, production bundle, and manual responsive/keyboard checks pass.

## Risks

- `border-input` resolves to transparent in light mode; use visible semantic border tokens locally.
- Card styling can hide focus or break label activation; verify full-card click and peer focus states.
- Global primitive edits could cause future regressions; keep implementation scoped.

## Unresolved Questions

None.

## Validation Log

- Date: 2026-07-20
- Mode: autonomous re-validation for `/ak:vibe --ship --beta` (issue #34 already marked plan-ready)
- Outcomes:
  - Scope remains local to `SharedCommentsSection`; no shared primitive change required.
  - Root cause confirmed: light theme `--input: transparent` + `size-4` radio + split label target.
  - Acceptance criteria match issue #34; no open product questions.
  - Whole-plan consistency: phase-01/02 requirements align with overview and risks.

## Red Team Review

| Severity | Finding | Disposition | Rationale |
|----------|---------|-------------|-----------|
| Medium | Peer selector fails if radio/label order changes | Reject as plan change | Phase 1 already requires radio before label and verification of peer classes. |
| Medium | Double focus rings confuse keyboard users | Accept (apply in impl) | Local override: card owns focus-visible ring; radio uses border-only focus fallback. |
| Low | Global `RadioGroupItem` edit could regress future consumers | Reject as plan change | Plan already scopes to local classes only. |

### Whole-Plan Consistency Sweep

- No contradictory file targets, API claims, or success criteria across plan/phases.
- Ready for implementation.

<!-- slug: improve-comment-identity-radio-controls -->
