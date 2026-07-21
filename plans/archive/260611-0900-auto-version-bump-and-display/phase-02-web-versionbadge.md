---
phase: 2
title: "Web VersionBadge"
status: done
effort: "30m"
dependencies: []
---

# Phase 2: Web VersionBadge

## Overview

Inject `__APP_VERSION__` via Vite `define` at build time, create a `VersionBadge` component, and render it inside `AppShell` (authenticated layout only — blog excluded).

## Requirements

- Functional:
  - Show version string (e.g. `v0.1.5`) fixed bottom-right on all authenticated pages
  - Not shown on blog (`apps/blog` is a separate app — unaffected)
  - Not shown on public routes (`/sign-in`, `/terms`, `/privacy`)
- Non-functional:
  - Text: `text-xs`, `text-gray-300/40` (very subtle, non-intrusive)
  - No background, no border — just the text
  - Fixed position, low z-index, won't overlap interactive elements

## Architecture

```
vite.config.ts
  define: { __APP_VERSION__: JSON.stringify(pkg.version) }
      ↓
apps/web/src/app/components/version-badge.tsx
  <span fixed bottom-right>v{__APP_VERSION__}</span>
      ↓
apps/web/src/app/app-shell.tsx
  <AppShell>
    ...
    <VersionBadge />
  </AppShell>
```

## Related Code Files

- Modify: `apps/web/vite.config.ts` — add `define`
- Create: `apps/web/src/app/components/version-badge.tsx`
- Modify: `apps/web/src/app/app-shell.tsx` — import and render `<VersionBadge />`

## Implementation Steps

1. **`apps/web/vite.config.ts`** — read version from package.json and inject:

```typescript
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const pkg = require('./package.json')

export default defineConfig({
  // ...existing plugins...
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
})
```

2. **`apps/web/src/vite-env.d.ts`** (or `src/global.d.ts`) — add type declaration:

```typescript
declare const __APP_VERSION__: string
```

   Check if `vite-env.d.ts` already exists; add to it rather than creating a new file.

3. **`apps/web/src/app/components/version-badge.tsx`** — create component:

```tsx
export function VersionBadge() {
  return (
    <span className="fixed bottom-2 right-3 z-10 select-none text-xs text-gray-300/40">
      v{__APP_VERSION__}
    </span>
  )
}
```

4. **`apps/web/src/app/app-shell.tsx`** — add `<VersionBadge />` inside the `SidebarProvider` return, as the last child (after `SidebarInset`):

```tsx
import { VersionBadge } from './components/version-badge'

// inside AppShell return:
<SidebarProvider>
  <AppSidebarMenu ... />
  <SidebarInset ...>
    ...
  </SidebarInset>
  <VersionBadge />
</SidebarProvider>
```

## Success Criteria

- [ ] `vite.config.ts` has `define: { __APP_VERSION__: ... }`
- [ ] TypeScript compiles without errors (`pnpm typecheck`)
- [ ] `VersionBadge` renders `v0.x.x` text in bottom-right corner
- [ ] Badge is visually subtle (gray, no background)
- [ ] Not visible on blog, sign-in, terms, privacy pages

## Risk Assessment

| Risk | Mitigation |
|------|-----------|
| `createRequire` not available in ESM vite config | It is available via `node:module`; pattern already used in project |
| TypeScript complains about `__APP_VERSION__` | Add `declare const __APP_VERSION__: string` to `vite-env.d.ts` |
