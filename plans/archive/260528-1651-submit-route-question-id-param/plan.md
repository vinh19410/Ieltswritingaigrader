---
title: "Add question ID path param to submit route for reload persistence"
description: "Change /submit to /submit/$questionId so selected question survives page reload"
status: done
priority: P2
branch: "main"
tags: [web, routing, ux]
blockedBy: []
blocks: []
created: "2026-05-28T09:54:00.520Z"
createdBy: "ck:plan"
source: skill
---

# Add question ID path param to submit route for reload persistence

## Overview

Currently `/submit` reads `selectedQuestion` from Zustand memory state. On page reload, state is lost and the user sees an empty form. Fix: change route to `/submit/$questionId`, fetch question data from API on mount using the URL param, and keep Zustand as an optimistic cache only.

Also support `/submit/custom` for users who type their own question (no pre-selected question from DB).

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Add single-question API endpoint](./phase-01-add-single-question-api-endpoint.md) | Done |
| 2 | [Refactor submit route to use path param](./phase-02-refactor-submit-route-to-use-path-param.md) | Done |
| 3 | [Update navigation and query layer](./phase-03-update-navigation-and-query-layer.md) | Done |

## Dependencies

None — self-contained feature.
