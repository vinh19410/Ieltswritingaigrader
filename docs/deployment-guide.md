# Deployment Guide

Last updated: 2026-05-28

## Current Reality

There is no deployment config in the repository snapshot. The repo builds through Turborepo. The web app remains a static Vite bundle, and the API is a NestJS service that is not production-ready. MongoDB and OpenAI env values are needed for full API grading behavior; MongoDB Atlas env values are also used by the internal writing-question importer. Public question reads expose only `published` records.

## Verified Commands

```bash
node --version # must be >=20.19
pnpm install
pnpm run build
pnpm run typecheck
```

## What Exists Today

- Web build output in `apps/web/dist/`.
- API build output in `apps/api/dist/`.
- Contracts build output in `packages/contracts/dist/`.
- No CI workflow.
- No hosting adapter.
- No deployment environment variable schema.
- NestJS API server process only.
- API-local importer env placeholders in `.env.example`.

## Manual Static Deployment Path

1. Install dependencies.
2. Build the workspace.
3. Publish `apps/web/dist/` to a static host.
4. Configure the host to serve `index.html` for the SPA entry point.

## Hosting Notes

- Any static host should work if it can serve Vite output.
- If a future routing layer is added, the host must support SPA fallback.
- The current API needs a separate Node runtime before it can be deployed.
- Real grading will need explicit environment, CORS, and sensitive-value handling before launch.
- MongoDB Atlas connection values are local operator-sensitive values for importer use. Do not commit `.env`; use least-privilege database users.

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
- Should deployment stay static-only until the API grading path is hardened?
- Should CI be introduced before the first external deployment?
