---
title: "Filter Common Errors to unmatched-only annotations"
description: "Show only error categories whose examples weren't matched as inline annotations"
status: pending
priority: P2
branch: "develop"
tags: []
blockedBy: []
blocks: []
created: "2026-06-10T14:29:39.780Z"
createdBy: "ck:plan"
source: skill
---

# Filter Common Errors to unmatched-only annotations

## Overview

The Common Errors card should only show error categories where at least one example **was not** found/highlighted as an inline annotation in the essay. If all examples of a category were successfully matched inline, hide that category — the user already sees those via popovers. Unmatched errors surface in Common Errors as the only signal the user has for them.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Implement filter logic](./phase-01-implement.md) | Pending |

## Dependencies

Builds on `260610-2103-common-errors-summary-only-refactor` (completed — card already shows category+count only). No overlap with other open plans.
