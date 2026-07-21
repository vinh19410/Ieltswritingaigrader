# Router Adoption Scout Report

## Summary

TanStack Router not applied.

## Evidence

- `apps/web/package.json:62` has `react-router@7.13.0`.
- No `@tanstack/react-router` or `@tanstack/router-plugin` in `apps/web/package.json`.
- `pnpm-lock.yaml` has `react-router`, not TanStack Router packages.
- `apps/web/src/main.tsx:2-6` mounts `<App />` directly, no `RouterProvider`.
- `apps/web/src/app/App.tsx:23-128` owns `activeTab` state and renders Radix `TabsContent`.
- `apps/web/vite.config.ts:22-28` includes Figma resolver, React, Tailwind plugins only.
- `rg` found no `createRouter`, `createFileRoute`, `createRootRoute`, `routeTree.gen`, or `RouterProvider`.

## Current Navigation Model

- One top-level `App` component holds app section state.
- Sidebar receives `activeTab` and `onNavigate`.
- Results section gated by `gradingResult`.
- URL does not represent current app section.

## Migration Target

- Use TanStack Router file-based routing.
- Keep sidebar shell and feature components.
- Move section selection to URL routes.
- Keep essay selection/submission/result flow state local to the app shell for first pass.

## Unresolved Questions

None.
