---
phase: 4
title: "Deploy docs ADMIN_USER_IDS"
status: completed
priority: P1
effort: "30-60m"
dependencies: [1]
---

# Phase 4: Deploy docs ADMIN_USER_IDS

## Overview

Document the new operator env var so beta/prod deploys can enable admin access fail-closed-by-default without tribal knowledge.

## Requirements

- Functional:
  - Document `ADMIN_USER_IDS` (comma-separated Clerk user ids)
  - State empty/missing = no admins (fail-closed)
  - Note restart required after change
  - Point operators to `/admin` UI after allowlist set
- Surfaces to update (only if present and operator-facing):
  - `docs/deployment-guide.md` env section
  - `.env.example` placeholder
  - Optional one-line in `docs/system-architecture.md` or `codebase-summary.md` if those list auth guards — keep minimal

## Related Code Files

- Modify: `docs/deployment-guide.md`
- Modify: root `.env.example` and `apps/api/.env.example` (if not already in phase 1)
- Optional: `docs/system-architecture.md` — one sentence under auth

## Implementation Steps

1. Read current env tables in deployment guide
2. Add `ADMIN_USER_IDS` row + short security note
3. Ensure `.env.example` includes empty key
4. Avoid putting real user ids in docs/commits

## Success Criteria

- [ ] Ops can find `ADMIN_USER_IDS` in deploy docs
- [ ] Fail-closed behavior documented
- [ ] No real Clerk ids committed

## Risk Assessment

- Low. Docs-only; no runtime change beyond phase 1 env read.
