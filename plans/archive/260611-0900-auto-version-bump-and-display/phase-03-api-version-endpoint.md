---
phase: 3
title: "API Version Endpoint"
status: done
effort: "20m"
dependencies: []
---

# Phase 3: API Version Endpoint

## Overview

Add `GET /version` to `app.controller.ts` (same file as `/health`). Response: `{ version, buildAt }`. Values come from `APP_VERSION` and `BUILD_AT` env vars set by CI before deploying to Render.

## Requirements

- Functional:
  - `GET /version` returns `{ version: string, buildAt: string | null }`
  - No auth required (public endpoint, same as `/health`)
  - `version` fallback: `"dev"` when env var not set
  - `buildAt` fallback: `null` when env var not set
- Non-functional:
  - Env vars set by Render build script or GitHub Actions deploy step

## Architecture

```
CI/CD (GitHub Actions or Render)
  sets APP_VERSION=0.1.5
  sets BUILD_AT=2026-06-11T09:00:00.000Z
      ↓
NestJS process.env
      ↓
GET /version → { version: "0.1.5", buildAt: "2026-06-11T09:00:00.000Z" }
```

## Related Code Files

- Modify: `apps/api/src/app.controller.ts` — add `@Get('version')` method

## Implementation Steps

1. **`apps/api/src/app.controller.ts`** — add `/version` endpoint alongside `/health`:

```typescript
@Get('version')
getVersion() {
  return {
    version: process.env.APP_VERSION ?? 'dev',
    buildAt: process.env.BUILD_AT ?? null,
  };
}
```

2. **Render build script** (`render.yaml` or Render dashboard) — add env vars before deploy. In `render.yaml`, add to `envVars`:

```yaml
- key: APP_VERSION
  value: ""   # populated by CI step before deploy, or set manually in dashboard
- key: BUILD_AT
  value: ""   # populated by CI step
```

   For a simpler approach: set `APP_VERSION` and `BUILD_AT` in the Render dashboard as static env vars, and update them as part of the GitHub Actions deploy step if Render deploy is triggered from CI. If Render auto-deploys from GitHub push, use Render's built-in `RENDER_GIT_COMMIT` or just read version from `package.json` at startup instead.

   **Alternative (simpler, no CI coordination needed):** Read version directly from `package.json` at API startup:

```typescript
// app.controller.ts
import { readFileSync } from 'fs'
import { join } from 'path'

const pkg = JSON.parse(readFileSync(join(__dirname, '../../package.json'), 'utf8'))

@Get('version')
getVersion() {
  return {
    version: pkg.version,
    buildAt: process.env.BUILD_AT ?? null,
  };
}
```

   This is simpler because `package.json` version is already bumped and included in the deployed build. Recommended over env var for `version`.

## Success Criteria

- [ ] `GET /version` returns `200` with `{ version, buildAt }`
- [ ] `version` reflects current `package.json` version (or `APP_VERSION` env)
- [ ] `buildAt` is `null` when env not set (no crash)
- [ ] Endpoint is publicly accessible (no auth guard)
- [ ] TypeScript compiles cleanly

## Risk Assessment

| Risk | Mitigation |
|------|-----------|
| `package.json` path differs in Render dist | Use `__dirname` relative path; or prefer `process.env.APP_VERSION` set by CI |
| `BUILD_AT` never set → always null | Acceptable; can add Render env var later if needed |
