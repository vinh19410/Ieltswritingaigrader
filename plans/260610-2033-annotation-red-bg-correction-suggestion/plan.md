---
title: "Annotation: red background highlight + prominent correction in popover"
description: "Change error highlight from wavy underline to red background; make suggested correction prominent in popover"
status: pending
priority: P1
branch: "develop"
tags: ["ux", "feedback"]
blockedBy: []
blocks: []
created: "2026-06-10T13:34:43.239Z"
createdBy: "ck:plan"
source: skill
---

# Annotation: red background highlight + prominent correction in popover

## Overview

Two visual UX fixes to `essay-annotation-view.tsx`:

1. **Red background highlight** — replace `underline decoration-wavy decoration-destructive` with a red background tint so erroneous text is immediately obvious without requiring the reader to notice the underline.
2. **Prominent correction** — the Popover currently shows correction with a small `→` prefix. Restructure so the corrected sentence appears as a clearly-labelled "Gợi ý sửa" block at the top, before the explanation.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Update annotation style and popover content](./phase-01-update-annotation-style-and-popover-content.md) | Pending |

## Key Files

| File | Change |
|------|--------|
| `apps/web/src/app/components/essay-annotation-view.tsx` | Highlight style + Popover layout |

## Dependencies

None — single file change, no contract or store impact.
