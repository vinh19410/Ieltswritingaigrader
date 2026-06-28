# Research Report: Minimal API bootstrap for a Turborepo with a Vite/React web app

Date: 2026-05-23

## Executive Summary

The best default shape for this repo is a separate `apps/api` service plus a small shared contract package, not a mixed web/server app. Keep the API thin, keep shared types in `packages/contracts`, and let Turborepo orchestrate `dev`, `build`, `typecheck`, `lint`, and `test` across apps/packages. That fits the current repo, which is still just a Vite SPA with no backend yet ([README.md](/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/README.md), [package.json](/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/package.json), [pnpm-workspace.yaml](/Users/vinhtran/Documents/project/personal/Ieltswritingaigrader/pnpm-workspace.yaml)).

For the API framework itself, the pragmatic small-repo default is `Hono` with a Node adapter. It is the lightest option among the serious candidates that still gives a clean request/response shape and a good path to type sharing. If the API starts to grow into a plugin-heavy HTTP service, `Fastify` becomes the better long-term fit. If the API is only ever consumed by the Vite app and you want strongest end-to-end type coupling, `tRPC` is the type-sharing winner, but it is a more opinionated architectural choice.

## Recommendation

1. Create `apps/api` as a separate service.
2. Create `packages/contracts` for runtime schemas and inferred DTO types.
3. Use `Hono` as the bootstrap framework unless you already know you need Fastify-style plugins, schema hooks, or deeper HTTP server structure.
4. Keep the web app importing only exported contract surfaces, never deep-importing server internals.

```mermaid
flowchart LR
  web[apps/web\nVite + React] --> contracts[packages/contracts\nschemas + DTOs]
  api[apps/api\nHono service] --> contracts
  turbo[turbo.json\nbuild/dev/test graph] --> web
  turbo --> api
  turbo --> contracts
```

## Option Comparison

| Option | Fit for small repo | Type sharing | Complexity | Risk / tradeoff |
| --- | --- | --- | --- | --- |
| Hono + contracts | Best default | Strong via shared schemas or RPC-style typing | Low | Smaller ecosystem than Fastify; you define more patterns yourself |
| Fastify + contracts | Good if API will grow | Strong via type providers + schemas | Medium | More bootstrap/config than Hono |
| tRPC-only boundary | Best if web app is the only client | Best-in-class | Low-medium | Ties API shape tightly to TypeScript client/server coupling |
| Express + contracts | Only if team already prefers it | Weakest out of the box | Lowest initial | More DIY for validation, typing, and long-term consistency |

## Shared Package Boundary

Use one explicit contract package:

- `packages/contracts`
- Export only API-facing schemas, request/response DTOs, and route constants.
- Prefer runtime schemas that also infer TypeScript types, so the web app and API share one source of truth.
- Add package `exports` so consumers import only the public surface, not internal files.
- Keep UI code out of this package to avoid circular dependencies and accidental coupling.

This boundary is the main thing that makes a Turborepo useful for shared types. Turborepo’s docs emphasize task orchestration and package-level structure; TypeScript project references give you a clean build/type boundary for these shared packages ([Turborepo tasks](https://turborepo.com/docs), [TypeScript project references](https://www.typescriptlang.org/docs/handbook/project-references), [Node package exports](https://nodejs.org/docs/latest-v22.x/api/packages.html)).

## Task Scripts To Plan For

Plan these at root and per package:

- `dev`
- `build`
- `typecheck`
- `lint`
- `test`
- `check` or `ci` as the root aggregate command

Recommended shape:

- Root scripts call `turbo run dev|build|typecheck|lint|test|check`.
- `apps/web` owns Vite scripts.
- `apps/api` owns server startup and build scripts.
- `packages/contracts` should be buildable and typecheckable, even if it has no runtime.
- `dev` should be persistent.
- `build` should cache outputs.
- `typecheck` and `lint` should be deterministic and cheap enough to run in CI.

That matches Turborepo’s task-pipeline model, where package scripts are the units of work and `turbo.json` wires dependencies between them ([Configuring tasks](https://turborepo.com/repo/docs/crafting-your-repository/configuring-tasks), [package configurations](https://turborepo.com/docs/reference/package-configurations), [turbo.json reference](https://turborepo.com/docs/reference/configuration)).

## Why Hono First

Hono is the best minimal default here because:

- It keeps the bootstrap surface small.
- It fits a `fetch`-style mental model, which is easy to share across web and API code.
- It has a direct Node path if you later decide not to deploy to edge runtimes.
- It supports type-aware patterns without forcing a large framework structure on a small repo.

Fastify is still a strong second choice when the API grows beyond “small service + shared contracts.” Its docs lean hard into schema validation, serialization, and TypeScript type providers, which is exactly where it starts to outperform lighter frameworks in maintainability ([Fastify Getting Started](https://fastify.dev/docs/latest/Guides/Getting-Started/), [Fastify validation](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/), [Fastify type providers](https://fastify.dev/docs/latest/Reference/Type-Providers/)).

## Risks And Tradeoffs

- Hono risk: if the API becomes large and plugin-heavy, you may want Fastify later.
- Fastify risk: more ceremony up front than a tiny repo likely needs today.
- tRPC risk: best for internal TS-only consumers, weaker fit if you later want non-TS clients or a more conventional public API.
- Express risk: lowest opinionated setup, but also the least help for shared type boundaries and validation discipline.

## Bottom Line

For this repo, start with `apps/api` + `packages/contracts` + `Hono`. That gives you the smallest credible API bootstrap, the cleanest type-sharing boundary for the Vite app, and the least wasted structure for a small workspace. If the API scope grows, the next migration path is usually Fastify, not Express.

## Sources

- Turborepo docs: https://turborepo.com/docs
- Turborepo task configuration: https://turborepo.com/repo/docs/crafting-your-repository/configuring-tasks
- Turborepo package configurations: https://turborepo.com/docs/reference/package-configurations
- Turborepo `turbo.json` reference: https://turborepo.com/docs/reference/configuration
- Hono docs: https://hono.dev/docs
- Hono Node.js getting started: https://hono.dev/docs/getting-started/nodejs
- Hono RPC docs: https://hono.dev/docs/guides/rpc
- Hono validation docs: https://hono.dev/guides/validation
- Fastify getting started: https://fastify.dev/docs/latest/Guides/Getting-Started/
- Fastify validation and serialization: https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/
- Fastify type providers: https://fastify.dev/docs/latest/Reference/Type-Providers/
- TypeScript project references: https://www.typescriptlang.org/docs/handbook/project-references
- Node.js package exports: https://nodejs.org/docs/latest-v22.x/api/packages.html
- Express home: https://expressjs.com/
- tRPC home: https://trpc.io/
