# TanStack Router Docs Research

## Sources

- TanStack Router Quick Start: https://tanstack.com/router/latest/docs/quick-start
- TanStack Router Vite installation: https://tanstack.com/router/latest/docs/installation/with-vite
- TanStack Router file-based routing: https://tanstack.com/router/latest/docs/routing/file-based-routing
- TanStack Router creating a router: https://tanstack.com/router/latest/docs/guide/creating-a-router
- npm registry checked 2026-05-24: `@tanstack/react-router` latest `1.170.8`, `@tanstack/router-plugin` latest `1.168.11`.

## Findings

- Existing React projects install `@tanstack/react-router`.
- Vite file-based routing needs `@tanstack/router-plugin` as dev dependency.
- Vite plugin order matters: `tanstackRouter(...)` before `react()`.
- Defaults: `src/routes`, generated `src/routeTree.gen.ts`.
- File-based routing is the recommended route configuration for most projects.
- `createRouter` needs a generated or manual route tree.
- TypeScript declaration merging registers the router type globally.
- Generated `routeTree.gen.ts` is managed output. Do not hand-edit.

## Repo Fit

- Current app already has React 18, ReactDOM 18, Vite 6, TypeScript 6.
- File-based routing fits current Vite app without introducing TanStack Start.
- Keep routing under `apps/web/src/routes` and router setup under `apps/web/src/router.tsx`.

## Unresolved Questions

None.
