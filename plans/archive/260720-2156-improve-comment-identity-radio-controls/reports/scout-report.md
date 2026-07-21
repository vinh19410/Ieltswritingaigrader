# Scout Report — Comment Identity Radio Controls

Date: 2026-07-20

## Evidence

- User screenshot: unchecked radio nearly invisible; selected dot readable but target still small; label/card affordance unclear.
- `apps/web/src/app/components/shared-comments-section.tsx`: identity group uses two `flex items-center gap-2` rows. Only the 16px radio and label text communicate selection.
- `apps/web/src/app/components/ui/radio-group.tsx`: item uses `size-4 border-input` with Radix state and focus behavior.
- `apps/web/src/styles/theme.css`: light mode sets `--input: transparent`; therefore `border-input` has no visible unchecked ring against white.
- Repository search: `SharedCommentsSection` is the only current consumer of `RadioGroupItem`.
- Existing identity state/mutation is correct: default `anonymous`; `onValueChange` updates `identityMode`; create mutation sends `{ content, identityMode }`.
- Design guidelines require native/Radix semantics, sufficient contrast, keyboard access, existing tokens, and mobile usability.
- Web validation gates: `pnpm --filter @writebuddy/web typecheck` and `pnpm --filter @writebuddy/web build`. No component-test harness exists for a styling-only interaction test.

## Recommended Direction

- Keep Radix RadioGroup behavior.
- Create two local, full-surface option cards linked by `id`/`htmlFor`.
- Use visible semantic borders, selected tint, full-card focus-visible ring, and minimum 44px target.
- Stack on narrow screens; balance into two columns when space allows.
- Avoid backend, contract, i18n, dependency, or global primitive changes.

Unresolved questions: None.
