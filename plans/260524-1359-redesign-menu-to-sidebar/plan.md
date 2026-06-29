# Redesign Menu To Sidebar

## Status

Done.

## Context

- Request: redesign current top menu into a sidebar menu.
- App shell: `apps/web/src/app/App.tsx`.
- Existing primitive: `apps/web/src/app/components/ui/sidebar.tsx`.
- Design source: `ck:stitch` requested, but local Stitch generate is blocked because `STITCH_API_KEY` is not set.

## Requirements

- Replace the top five-tab menu with sidebar navigation.
- Preserve current submit, results, progress, drills, and plans flows.
- Keep Results disabled until a grading result exists.
- Keep responsive mobile access to navigation.
- Preserve neutral product-demo visual direction.

## Implementation Steps

1. Use existing sidebar primitives and app state.
2. Move app title/status into the sidebar.
3. Keep `TabsContent` for current view rendering.
4. Add mobile sidebar trigger in the top bar.
5. Update docs for the app shell change.
6. Run typecheck/build verification.

## Success Criteria

- Navigation works from the sidebar.
- Results remains gated before essay submit.
- Mobile can open sidebar through a visible trigger.
- `pnpm run typecheck` and `pnpm run build` pass.

## Open Questions

None.
