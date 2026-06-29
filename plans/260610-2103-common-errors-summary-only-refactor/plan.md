---
title: "Refactor Common Errors to summary-only (remove redundant examples)"
description: ""
status: pending
priority: P2
branch: "develop"
tags: []
blockedBy: []
blocks: []
created: "2026-06-10T14:06:27.519Z"
createdBy: "ck:plan"
source: skill
---

# Refactor Common Errors to summary-only (remove redundant examples)

## Overview

Remove the redundant examples block (text/correction/explanation) from the Common Errors card in `GradingResults.tsx`. The inline `EssayAnnotationView` already surfaces this data via hover popovers. Keep only category name + count badge so the section serves as a quick error-type summary without duplicating inline annotation content.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Refactor Common Errors card](./phase-01-refactor.md) | Completed |

## Dependencies

No cross-plan dependencies. Related plan `260610-2033-annotation-red-bg-correction-suggestion` touches `essay-annotation-view.tsx` only — no file overlap.
