# Turborepo Minimal Workspace Layout for This Repo

## Recommendation

Use a single root `turbo.json`, a pinned `packageManager` field in root `package.json`, and a conventional `apps/*` + `packages/*` workspace split. Keep the current Vite app as `apps/web` when you introduce the first second package, and add shared packages only when there is actual reuse.

Given the repo already has `npm` scripts and a `package-lock.json`, the least disruptive migration is to keep npm as the canonical package manager unless the team intentionally switches the whole repo to pnpm. Do not keep mixed signals between `package-lock.json`, `pnpm-workspace.yaml`, and `packageManager`.

## Minimal Folder Layout

```text
.
├── apps/
│   └── web/                # current Vite app
│       ├── package.json
│       ├── index.html
│       ├── src/
│       └── vite.config.ts
├── packages/
│   ├── ui/                 # shared UI primitives, only if reused
│   └── utils/              # shared helpers, only if reused
├── package.json
├── turbo.json
└── package-lock.json       # or pnpm-lock.yaml if fully switching
```

## Root Config Files To Add

1. `package.json`
   - Add `packageManager`.
   - Add workspace globs for the chosen package manager.
   - Add root scripts that call `turbo run ...`.

2. `turbo.json`
   - Keep it at repo root.
   - Define only the shared tasks you actually need.

3. `.gitignore`
   - Add `.turbo`.

## Workspace Config

Use the standard non-nested workspace pattern:

```json
{
  "workspaces": ["apps/*", "packages/*"]
}
```

If you use pnpm, the equivalent is `pnpm-workspace.yaml` with the same globs. Do not use nested patterns like `apps/**` or `packages/**`.

## Root `turbo.json` Baseline

Keep the first pass small:

```json
{
  "$schema": "https://turborepo.com/schema.json",
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"]
    },
    "dev": {
      "cache": false,
      "persistent": true
    }
  }
}
```

Add `lint` and `test` only after those scripts exist in the workspace packages.

## Scripts To Expose

Root scripts:

- `dev`: `turbo run dev`
- `build`: `turbo run build`
- `lint`: `turbo run lint` when lint exists
- `test`: `turbo run test` when test exists

Package scripts:

- `apps/web`: `dev`, `build`
- shared packages: `build` if they compile, otherwise only the scripts they actually need

## Shared Package Conventions

- Put reusable code in `packages/*`.
- Give every package its own `package.json`.
- Reference internal packages with workspace-aware deps, not relative path hacks.
- Keep shared config in dedicated packages only when repetition appears.
- Prefer a root `turbo.json` first; add package-level `turbo.json` only when a package needs different task behavior.

## Migration Notes From a Single Vite App

- Turborepo supports single-package workspaces directly, so you can add `turbo` before splitting the app.
- `npm create vite` style repos do not need special setup for a single-package start.
- When you are ready for multiple apps, move the current app to `apps/web` and add `apps/*` / `packages/*` workspaces.
- Turborepo recommends the standard workspace split and explicitly warns against nested package layouts.

## Constraints For Planning

- Choose one package manager and pin it at the root.
- Keep the workspace layout flat and conventional.
- Keep `turbo.json` root-first; use package configs only for package-specific overrides.
- Do not assume any backend framework. If an API app is added later, it can live under `apps/api` with the same workspace conventions.

## Sources

- [Add to an existing repository](https://turborepo.com/repo/docs/getting-started/add-to-existing-repository)
- [Single-package workspaces](https://turborepo.com/docs/guides/single-package-workspaces)
- [Structuring a repository](https://turborepo.com/docs/guides/workspaces)
- [Configuring turbo.json](https://turborepo.com/docs/reference/configuration)
- [Creating an Internal Package](https://turborepo.com/docs/crafting-your-repository/creating-an-internal-package)
- [Package Configurations](https://turborepo.com/docs/reference/package-configurations)
- [Upgrading](https://turborepo.com/repo/docs/crafting-your-repository/upgrading)
