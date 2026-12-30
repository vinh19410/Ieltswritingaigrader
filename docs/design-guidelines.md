# Design Guidelines

Last updated: 2026-12-24

## Design Direction

A calm study space: cool off-white surfaces, one indigo brand colour for the action that matters, and tinted surfaces for status. Mèo Cam, the orange cat, is the one playful element and appears only where it gives advice or softens an empty or waiting screen. Every screen exists in Light and Dark.

## Visual System

All values live in `apps/web/src/styles/theme.css`. Use the token, never the value: `apps/web/test/no-hardcoded-palette.test.ts` fails on Tailwind palette classes and hex colours in `src/app` and `src/routes`, and lists the few files that may keep their own (logos, the mascot drawing, the maintenance screen).

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `background` / `card` | `#f8f9fc` / `#ffffff` | `#0b1120` / `#111827` | Page / raised surface |
| `foreground` / `muted-foreground` | `#0f172a` / `#566479` | `#f8fafc` / `#94a3b8` | Text / secondary text |
| `primary` / `primary-hover` | `#4f46e5` / `#4338ca` | `#818cf8` / `#a5b4fc` | Main action, focus ring, progress |
| `destructive` | `#b91c1c` | `#f87171` | Actions that remove something |
| `border` / `border-strong` / `input` | `#e2e8f0` / `#cbd5e1` / `#7c8aa0` | `#243247` / `#334155` / `#64748b` | Dividers / hover / control outlines |

- **Tinted surfaces:** `brand`, `mascot`, `success`, `warning` and `danger` each come as `-soft`, `-soft-border` and `-soft-foreground`. Use the three together; the foreground is only checked for contrast on its own tint.
- **IELTS criteria:** `criterion-tr` (blue), `criterion-cc` (violet), `criterion-lr` (amber) and `criterion-gra` (rose) each have `-soft`, `-active`, `-border`, `-foreground` and `-solid`. Tabs, essay highlights, error cards and charts all use them; `chart-1` to `chart-4` point at the `-solid` values.
- **Radius:** `0.75rem` base. **Shadows:** `shadow-xs` to `shadow-lg`, with separate values for Dark.
- **Always white:** question charts and payment QR codes sit on white in both themes, because the pictures are drawn for it and banking apps must be able to scan the code.

## Light And Dark

- Learners choose Light, Dark or the device setting in the account menu; the landing page has a Light/Dark button. The choice is shared and Light is the default.
- `apps/web/index.html` sets the `dark` class before the app loads, so a Dark page does not flash white. Keep it in step with `THEME_STORAGE_KEY` in `theme-config.ts`.
- `THEME_TOGGLE_ENABLED` in the same file is the switch to go back to Light only. Remove the script from `index.html` when turning it off.

## Typography

- Interface text is Inter. Essays, the learner's and the rewritten one, are set in serif.
- Patrick Hand (`font-hand`) is Mèo Cam's handwriting in the lessons, for short notes in `text-pen` or in green. Never use it for instructions, buttons or errors.
- One `h1` per page. Keep the default HTML heading scale in `theme.css` as the fallback baseline.
- Use utility classes for emphasis and hierarchy in feature views.
- Keep body copy concise and readable.
- Preserve the strong display treatment on the app title and section titles.

## Layout

- Use a persistent left sidebar for top-level app sections on desktop.
- Use a compact mobile header with a sidebar trigger for small screens.
- Use centered content widths for the main demo screens.
- Use cards for major content groups.
- Start the writing flow with a question selection view before showing the essay submit form.
- For the custom checker, keep the single essay textarea and one-file upload in the same visual group; when a file is selected, hide the textarea and keep the remove action obvious.
- Keep tabbed navigation for nested section content, not the top-level shell.
- Use grids for score summaries, plan cards, and chart panels.
- Every page opens on phones without sideways scrolling, except the two places where an essay is written. The writing room and the Full Test ask phones for a larger screen and portrait tablets to rotate.
- The feedback button lives in the sidebar, the phone top bar and the full-screen header. Do not float it over content.
- Use the `lg` two-column split for grading results and rewrite/action rows so iPad Air landscape gets the desktop product layout.
- On submit, official questions use a three-column layout (writing guide / editor / collocations) from `lg` so iPad Mini/Air/Pro landscape fullscreen matches desktop.
- The switch between "Từng phần" and "Tự do" sits right above the essay paper, next to the text it changes. It is hidden while the model answer is shown, because that always shows its parts.
- Inside the guide pane, label + hint pairs stack when the pane is narrower than 272px (named container query `@container/guide`) and row out on wider panes, so narrow iPad 3-column panes never clip hint text.
- Keep spacing generous enough for mobile but not oversized on desktop.

## Component Patterns

- Use the existing shadcn-style controls first: `Button`, `Card`, `Tabs`, `Badge`, `Select`, `Progress`, and the matching wrappers in `apps/web/src/app/components/ui/`.
- Keep icon usage lightweight and purposeful.
- Keep chart color palettes consistent across progress screens.
- Use badges for compact status and tier labels.

## Interaction Patterns

- Disable actions when required input is missing.
- Keep Submit and Results as internal writing-flow screens, not top-level sidebar sections.
- Reveal results after submit rather than auto-updating every keystroke.
- Keep drill exercises one-at-a-time with explicit check and next actions.
- Keep pricing cards static unless a payment flow exists.
- Keep custom upload validation simple: one file, clear file-type hint, clear size limit, and a direct return to typed input after remove.
- Keep grading criterion tabs color-coded even when inactive; active tabs should strengthen the same criterion color with a visible border.
- Essay highlights and inline error list items should keep the same criterion color language and select the matching score tab on click.

## Accessibility Notes

- Preserve native labels, buttons, and form controls where possible.
- Keep sufficient contrast on borders, text, and status colors.
- Do not rely on color alone for correctness states.
- Keep keyboard-friendly tab and select behavior through Radix primitives.
- Do not rely on criterion color alone: preserve tab labels, badges, and focus/active state.
- Keep file upload controls keyboard reachable and label the remove action clearly for screen readers.

## Do

- Match the current calm, instructional tone.
- Reuse the existing CSS variables and component wrappers.
- Use clear section labels and concise helper text.
- Keep mock-demo elements visually distinct from live product claims.

## Don't

- Do not introduce a heavy dashboard or enterprise look without a product reason.
- Do not spread the brand colour: one primary action per view, everything else outline, ghost or soft.
- Do not use the mascot next to payment, legal text or errors that lose work.
- Do not hide mock behavior behind production-style copy.
- Do not introduce visual noise that makes the grading flow harder to read.

## Open Questions

- Should the design system grow into a full component spec once the app becomes production-backed?
