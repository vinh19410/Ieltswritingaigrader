---
phase: 1
title: "Implement accessible identity option cards"
status: completed
priority: P2
effort: "1h 15m"
dependencies: []
---

# Phase 1: Implement accessible identity option cards

## Context Links

- Parent plan: [Improve comment identity radio controls](./plan.md)
- GitHub issue: [#34](https://github.com/vinh19410/Ieltswritingaigrader/issues/34)
- Related feature: [#31](https://github.com/vinh19410/Ieltswritingaigrader/issues/31)
- Evidence: [Scout report](./reports/scout-report.md)

## Overview

- Date: 2026-07-20
- Description: Replace the compact identity radio row with responsive, full-target option cards.
- Priority: P2
- Implementation status: Pending
- Review status: Pending

## Key Insights

- `RadioGroupItem` currently uses `size-4 border-input`; light theme sets `--input: transparent`, so the unchecked ring nearly disappears.
- The label and 16px radio split the effective click affordance.
- `SharedCommentsSection` is the only current `RadioGroupItem` consumer, but local styling still minimizes contract risk.
- Existing `identityMode` state and mutation payload are correct; this is presentation and interaction work only.

## Requirements

- Render Anonymous and Show my name as two clearly bounded choices.
- Give each choice a minimum 44px target and make its full surface activate the radio.
- Preserve Radix `role=radio`, roving focus, arrow-key navigation, anonymous default, and translated labels.
- Show distinct default, hover, selected, focus-visible, and inherited disabled affordances using theme tokens.
- Stack on narrow screens; use equal-width columns when room allows.
- Do not add dependencies or change API/contracts/i18n copy.

## Architecture

- Keep `RadioGroup` as state owner with the existing `value` and `onValueChange`.
- Use one local wrapper per option. Keep `RadioGroupItem` and a full-surface `Label` linked by matching `id`/`htmlFor`.
- Prefer a peer pattern: visually position the radio within the card; let `peer-data-[state=checked]` and `peer-focus-visible` style the full label surface.
- Use `border-border` for the unchecked control/card, then `border-primary` plus subtle `bg-primary/5` for selected state.
- Avoid nested interactive elements and avoid moving card semantics into a generic shared primitive for this fix.

## Related Code Files

- Modify: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/shared-comments-section.tsx` — option-card markup and local Tailwind states.
- Reference only: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/app/components/ui/radio-group.tsx` — preserve Radix behavior; no default edit.
- Reference only: `/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/apps/web/src/styles/theme.css` — semantic color tokens.

## Implementation Steps

1. Change the identity `RadioGroup` layout to a one-column grid on narrow widths and two balanced columns at an appropriate breakpoint.
2. Refactor each option into a local wrapper with a linked `RadioGroupItem` and full-card `Label`.
3. Increase the local radio visual to about 20px and replace transparent unchecked border styling with a visible semantic border.
4. Add card hover, selected, focus-visible, and inherited disabled styles without suppressing Radix state attributes.
5. Keep translation keys and the `identityMode` mutation path unchanged.

## Todo List

- [ ] Add full-surface option-card markup.
- [ ] Add responsive layout and minimum target size.
- [ ] Add visible unchecked, selected, hover, and focus states.
- [ ] Confirm no shared primitive/API/i18n edits are required.

## Success Criteria

- Both choices are immediately recognizable as selectable controls.
- Clicking text, whitespace, radio, or card edge selects the option.
- Checked state remains visually obvious without relying only on the inner dot.
- Existing comment creation still sends `anonymous` or `public` exactly as before.

## Risk Assessment

- Peer selectors can fail if DOM order changes; keep radio before label and verify generated classes.
- Double focus rings can add noise; style the card focus ring while retaining a visible radio focus fallback.
- Overly dark selected backgrounds can reduce text contrast; use subtle token-based tint.

## Security Considerations

- No auth, privacy, token, identity resolution, or comment-content behavior changes.
- Do not expose any additional user identity data in labels or client state.

## Next Steps

- Complete Phase 2 keyboard, theme, viewport, typecheck, and production bundle validation.
