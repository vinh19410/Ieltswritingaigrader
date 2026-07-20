---
title: "Phase 2: Validate interaction and accessibility"
phase: 2
status: completed
priority: P2
effort: "45m"
dependencies: [1]
---

# Phase 2: Validate interaction and accessibility

## Context Links

- Parent plan: [Improve comment identity radio controls](./plan.md)
- Implementation phase: [Implement accessible identity option cards](./phase-01-start.md)
- GitHub issue: [#34](https://github.com/vinh19410/Ieltswritingaigrader/issues/34)
- Design guidance: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/docs/design-guidelines.md`

## Overview

- Date: 2026-07-20
- Description: Prove the redesigned choices are operable, legible, responsive, and regression-safe.
- Priority: P2
- Implementation status: Pending
- Review status: Pending

## Key Insights

- The web package has typecheck and production-bundle gates but no React Testing Library component harness.
- Existing `apps/web/test` coverage is pure Node helper testing; adding a styling-only helper would be unnecessary abstraction.
- Shared routes intentionally support phones, so narrow viewport validation is required even though product app routes have device guards.

## Requirements

- Verify mouse/touch full-card selection and at least 44px target height.
- Verify Tab entry, arrow-key movement, Space selection where applicable, and visible focus on the active card.
- Verify anonymous default and unchanged public/anonymous mutation behavior.
- Verify unchecked/checked contrast in light and dark modes.
- Verify stacked narrow layout and balanced desktop layout without overlap or clipping.
- Pass focused web typecheck and production bundle.

## Architecture

- Use compile gates for TypeScript and Tailwind integration.
- Use manual interaction and visual checks for behavior that lacks a component-test harness.
- Do not add an extracted style model or test-only abstraction solely to create automated coverage.

## Related Code Files

- Validate: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/shared-comments-section.tsx`.
- Reference: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/ui/radio-group.tsx`.
- Reference: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/styles/theme.css`.

## Implementation Steps

1. Run `pnpm --filter @writebuddy/web typecheck`.
2. Run `pnpm --filter @writebuddy/web build`.
3. Open an authenticated shared submission and test the comment composer at roughly 360px, 768px, and desktop width.
4. Click every part of each option card; confirm one selection only and visible state movement.
5. Navigate the radio group by keyboard; confirm focus remains visible around the selected/focused card.
6. Check light and dark themes, long English/Vietnamese labels, hover, selected, and inherited disabled styles.
7. Post one anonymous and one public comment in a safe test context; confirm payload/result identity behavior is unchanged.

## Todo List

- [ ] Typecheck passes.
- [ ] Production bundle passes.
- [ ] Mouse/touch target checklist passes.
- [ ] Keyboard/focus checklist passes.
- [ ] Light/dark and responsive checklist passes.
- [ ] Anonymous/public behavior regression check passes.

## Success Criteria

- No compile or bundle regression.
- Both choices remain easy to distinguish before and after selection.
- Full-card activation, Radix keyboard navigation, and focus-visible treatment work.
- Shared-route phone and desktop layouts remain usable.
- No API, contract, privacy, or identity-copy changes occur.

## Risk Assessment

- Manual theme testing can miss contrast issues; compare the unchecked border against both actual backgrounds, not isolated tokens.
- Browser label activation can differ if markup is invalid; verify radio and label linkage in the rendered DOM.
- Responsive grid changes can compress labels; allow wrapping and avoid fixed widths.

## Security Considerations

- Use only test comments appropriate for the current environment; do not expose personal identity unexpectedly.
- Confirm the UI still sends only the existing `identityMode` value and does not add profile fields.

## Next Steps

- Mark issue #34 ready for review only after all checks pass.
- Update docs only if the implementation changes a reusable design-system rule; expected docs impact is none.
