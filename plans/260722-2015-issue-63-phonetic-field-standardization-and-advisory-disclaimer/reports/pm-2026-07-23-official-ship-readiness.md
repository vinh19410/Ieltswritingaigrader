---
title: "Issue 63 official ship readiness"
date: 2026-07-23
status: completed
scope: "v0.0.26 develop-to-main release candidate"
---

# Issue 63 — Official Ship Readiness

## Status

Plan phases and acceptance criteria remain complete. Pre-landing rollout blockers found during official ship were fixed and re-reviewed.

## Fresh Gates

| Gate | Result |
|---|---|
| `pnpm run test:ci` | 310/310 pass; 0 fail; 0 skipped |
| Turbo build/typecheck | 8/8 tasks pass |
| Deploy workflow contract | pass |
| `actionlint` | pass |
| Migration focused tests | 11/11 pass |
| Final review | pass; no blocker |

## Rollout Boundary

- Push to `main`: test, build, publish `latest` and SHA image only.
- Production migration: separate operator maintenance with exact SHA image and backup.
- Production deploy: manual dispatch; SHA must belong to `main`, DB must match Compose env, migration dry-run must be clean.
- Failure handling: previous stopped/running API image is tagged for rollback; health/version/vocabulary failures restore it.

Docs impact: major — workflow, deployment guide, runbook, architecture, roadmap, codebase summary, changelog, plan, report, journal synchronized.

## Unresolved Questions

None.
