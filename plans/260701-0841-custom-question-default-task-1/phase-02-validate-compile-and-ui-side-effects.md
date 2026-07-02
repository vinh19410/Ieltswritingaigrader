# Phase 02: Validate compile and UI side effects

## Overview
Run narrow validation for the default change and verify expected user-visible side effects.

## Validation steps
1. Run `pnpm run typecheck` from repo root.
2. Run `pnpm run check` from repo root.
3. Inspect side effects:
   - Task 1 button active initially.
   - Essay type select starts at `bar chart`.
   - Task 1 prompt image input visible initially.
   - Task 2 toggle still sets `opinion`, hides image input, and resets sections.

## Success Criteria
- [ ] `pnpm run typecheck` passes.
- [ ] `pnpm run check` passes or unrelated failure documented.
- [ ] No docs update required; behavior is a minor default-state change.

## Unresolved questions
None.
