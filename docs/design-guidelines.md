# Design Guidelines

Last updated: 2026-08-16

## Design Direction

The current UI uses a clean, neutral, product-demo look: white and near-black surfaces, subtle gray borders, compact cards, and direct accent colors for status and charts. The app is built from Figma Make output, so the design system should stay close to the current token baseline unless the product direction changes.

## Visual System

| Token Or Pattern | Current Value Or Behavior |
| --- | --- |
| Base font size | `16px` |
| Radius | `0.625rem` |
| Background | White in light mode, dark neutral in dark mode |
| Primary | Very dark neutral (`#030213`) |
| Secondary | Muted gray-blue tone |
| Destructive | Red accent (`#d4183d`) |
| Charts | Separate token set in `theme.css` |
| Sidebar tokens | Active for the app shell sidebar |

## Typography

- Keep the default HTML heading scale in `theme.css` as the fallback baseline.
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
- On product app surfaces, phones should show an unsupported notice and portrait tablets should show a rotate notice; public landing/auth/legal pages must remain reachable.
- Use the `lg` two-column split for grading results and rewrite/action rows so iPad Air landscape gets the desktop product layout.
- On submit, official questions use a three-column layout (writing guide / editor / collocations) from `lg` so iPad Mini/Air/Pro landscape fullscreen matches desktop.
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

- Match the current neutral, instructional tone.
- Reuse the existing CSS variables and component wrappers.
- Use clear section labels and concise helper text.
- Keep mock-demo elements visually distinct from live product claims.

## Don't

- Do not introduce a heavy dashboard or enterprise look without a product reason.
- Do not add purple-first branding by default.
- Do not hide mock behavior behind production-style copy.
- Do not introduce visual noise that makes the grading flow harder to read.

## Open Questions

- Should the product keep the current neutral palette or move to a stronger brand identity later?
- Should the chart and status color system be formalized into documented semantic tokens?
- Should the design system grow into a full component spec once the app becomes production-backed?
