# Deployment Guide

Last updated: 2026-05-23

## Current Reality

There is no deployment config in the repository snapshot. The app is a client-side Vite bundle, so the only verified build artifact is the static `dist/` directory produced by `npm run build`.

## Verified Commands

```bash
npm i
npm run build
```

## What Exists Today

- Vite build output in `dist/`.
- No CI workflow.
- No hosting adapter.
- No environment variable schema.
- No server process.

## Manual Static Deployment Path

1. Install dependencies.
2. Build the app.
3. Publish the `dist/` folder to a static host.
4. Configure the host to serve `index.html` for the SPA entry point.

## Hosting Notes

- Any static host should work if it can serve Vite output.
- If a future routing layer is added, the host must support SPA fallback.
- If a future backend appears, this guide will need a separate runtime and environment section.

## Not Yet Defined

- Canonical hosting provider.
- Cache or CDN strategy.
- Domain and SSL strategy.
- Preview or staging environment.
- Secret management.

## Deployment Gaps

- No automated deploy pipeline.
- No release checklist.
- No smoke-test step after build.
- No config for environment-specific URLs.

## Open Questions

- Which deployment target should become the default when the app is ready to ship?
- Should deployment stay static-only, or should a backend be added before launch?
- Should CI be introduced before the first external deployment?
