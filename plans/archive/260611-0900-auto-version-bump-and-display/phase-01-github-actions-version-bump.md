---
phase: 1
title: "GitHub Actions Version Bump"
status: done
effort: "1h"
dependencies: []
---

# Phase 1: GitHub Actions Version Bump

## Overview

Create `.github/workflows/version-bump.yml` that triggers on push to `main` only when code files change. It bumps patch version in root `package.json`, syncs to `apps/web/package.json` and `apps/api/package.json`, then commits `[skip ci] bump version to vX.X.X` back to main.

## Requirements

- Functional:
  - Trigger only on `apps/**` or `packages/**` changes (not docs, plans, markdown)
  - Bump patch version: `0.1.4` → `0.1.5`
  - Sync version across 3 `package.json` files
  - Commit with `[skip ci]` to prevent re-trigger
- Non-functional:
  - Needs a GitHub token with write access to push (use `secrets.GITHUB_TOKEN` with `contents: write` permission)
  - Must not run on the bump commit itself

## Architecture

```
push to main (code changed)
  → checkout with write token
  → npm version patch (root package.json)
  → node script: sync version to apps/web + apps/api package.json
  → git commit "[skip ci] bump version to vX.X.X"
  → git push
```

## Related Code Files

- Create: `.github/workflows/version-bump.yml`
- No changes to existing files

## Implementation Steps

1. Create `.github/workflows/version-bump.yml`:

```yaml
name: Version Bump

on:
  push:
    branches:
      - main
    paths:
      - 'apps/**'
      - 'packages/**'

permissions:
  contents: write

jobs:
  bump-version:
    runs-on: ubuntu-latest
    # Skip if this is the bump commit itself
    if: "!contains(github.event.head_commit.message, '[skip ci]')"
    steps:
      - uses: actions/checkout@v4
        with:
          token: ${{ secrets.GITHUB_TOKEN }}
          fetch-depth: 0

      - name: Configure git
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "github-actions[bot]@users.noreply.github.com"

      - uses: actions/setup-node@v4
        with:
          node-version: '22'

      - name: Bump patch version
        id: bump
        run: |
          npm version patch --no-git-tag-version
          VERSION=$(node -p "require('./package.json').version")
          echo "version=$VERSION" >> $GITHUB_OUTPUT

      - name: Sync version to apps
        run: |
          VERSION=${{ steps.bump.outputs.version }}
          node -e "
            const fs = require('fs');
            ['apps/web/package.json', 'apps/api/package.json'].forEach(f => {
              const pkg = JSON.parse(fs.readFileSync(f, 'utf8'));
              pkg.version = '$VERSION';
              fs.writeFileSync(f, JSON.stringify(pkg, null, 2) + '\n');
            });
          "

      - name: Commit and push
        run: |
          git add package.json apps/web/package.json apps/api/package.json
          git commit -m "[skip ci] bump version to v${{ steps.bump.outputs.version }}"
          git push
```

2. Verify the workflow fires correctly by merging a test code change PR into main.

## Success Criteria

- [ ] Workflow file exists at `.github/workflows/version-bump.yml`
- [ ] Workflow triggers on code changes to `apps/**` or `packages/**`
- [ ] Workflow does NOT trigger on markdown, docs, plans, `.claude` changes
- [ ] Patch version increments in root + both app `package.json`
- [ ] Commit message contains `[skip ci]` — no infinite loop
- [ ] Subsequent push of bump commit does not re-trigger workflow

## Risk Assessment

| Risk | Mitigation |
|------|-----------|
| `GITHUB_TOKEN` may lack push rights by default | Add `permissions: contents: write` to workflow |
| Race condition on concurrent PRs | Acceptable for personal project; retry would just bump twice |
| Branch protection rules blocking bot push | If needed, use a PAT with bypass; check repo settings |
