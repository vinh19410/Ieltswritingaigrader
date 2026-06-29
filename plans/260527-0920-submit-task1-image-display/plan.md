---
title: Show Task 1 image on submit page
description: >-
  Display imageUrl on /submit when a Task 1 question is selected, alongside the
  prompt text
status: completed
priority: P2
branch: main
tags:
  - ui
  - task1
blockedBy: []
blocks: []
created: '2026-05-27T02:21:53.334Z'
createdBy: 'ck:plan'
source: skill
---

# Show Task 1 image on submit page

## Overview

Task 1 questions often include a chart/diagram image. When a question is selected and navigated to `/submit`, `EssaySubmission` currently only shows the prompt text. This plan adds image rendering in the Question/Prompt section when `selectedQuestion.imageUrl` is present.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Implement](./phase-01-implement.md) | Completed |
| 2 | [Test](./phase-02-test.md) | Completed |

## Dependencies

None — single-file UI change, no API or contract changes needed.
