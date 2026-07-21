---
title: "Fix 'Theo tiêu chí' tab chart"
description: "Replace meaningless bar chart (essay1-5) with per-criterion line chart over time"
status: completed
priority: P2
effort: 1h
branch: develop
tags: [frontend, tracking, chart, ux]
created: 2026-07-06
---

# Fix "Theo tiêu chí" Tab Chart

## Problem

Tab "Theo tiêu chí" renders a `BarChart` where X-axis = criterion name and each bar group shows `essay1`…`essay5`. The essay numbering is anonymous — no date, no title — making the chart unreadable and useless.

## Solution

Reshape the data transform and swap to `LineChart` with:
- X-axis = formatted submission date
- 4 `<Line>` components — one per criterion
- Tooltip shows all 4 band scores at a given date

The `date` field already exists in `criteriaProgress[].submissions[].date` (contracts). No backend changes needed.

## Phases

| # | Phase | Status | File |
|---|-------|--------|------|
| 1 | Reshape data + swap chart | pending | [phase-01](./phase-01-reshape-data-swap-chart.md) |

## Acceptance Criteria

- Tab "Theo tiêu chí" shows a line chart with date on X-axis
- 4 colored lines, one per criterion, labeled in legend
- Tooltip shows band score per criterion on hover
- No `essay1`/`essay2` labels anywhere in this tab
- No backend or contract changes
