---
title: "Collocations thêm nghĩa tiếng Việt"
description: "Extend collocation items from plain English strings to {phrase, meaning} objects so users see a Vietnamese gloss alongside each English phrase."
status: completed
priority: P2
branch: "develop"
tags: []
blockedBy: []
blocks: []
created: "2026-06-28T10:26:59.025Z"
createdBy: "ck:plan"
source: skill
---

# Collocations thêm nghĩa tiếng Việt

## Overview

Currently each collocation item is a plain English string (`items: string[]`). This plan adds a `meaning` (Vietnamese gloss) field so every item becomes `{ phrase: string; meaning: string }`. The change is a **breaking schema change** applied consistently across contracts, API, and web in one delivery.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Update contracts schema](./phase-01-update-contracts-schema.md) | Completed |
| 2 | [Update API prompt and parser](./phase-02-update-api-prompt-and-parser.md) | Completed |
| 3 | [Update web UI and fallbacks](./phase-03-update-web-ui-and-fallbacks.md) | Completed |

## Dependencies

Phase 1 must complete before 2 and 3 (new type must exist). Phases 2 and 3 can proceed in parallel after Phase 1.
