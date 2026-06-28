---
title: "Essay Submission Resizable Panels with Min Width"
description: "Replace fixed-width layout in EssaySubmission with react-resizable-panels, setting min width constraints for all 3 frames"
status: completed
priority: P2
branch: "develop"
tags: ["ui", "resizable", "essay-submission"]
blockedBy: []
blocks: []
created: "2026-06-28T09:44:38.432Z"
createdBy: "ck:plan"
source: skill
---

# Essay Submission Resizable Panels with Min Width

## Overview

`EssaySubmission.tsx` hiện có 3 frame cố định: Writing Guide (left, w-80), Essay Editor (main, flex-1), Collocations (right, w-72). Plan này thay thế bằng `ResizablePanelGroup` với `minSize` constraint cho từng panel.

Áp dụng cho cả trang làm bài đơn (`/submit/:questionId`) và full-test session (`FullTestSession`).

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Implement Resizable Layout](./phase-01-implement-resizable-layout.md) | Pending |

## Acceptance Criteria

- 3 panels có thể resize bằng drag handle
- Left panel (Writing Guide): minSize=15% — không collapse nhỏ hơn ~200px
- Main panel (Essay Editor): minSize=40% — luôn đủ rộng để viết bài
- Right panel (Collocations): minSize=15%
- Responsive breakpoints giữ nguyên: left panel chỉ hiện ở `lg+`, right panel chỉ hiện ở `xl+`
- Drag handle có visible grip indicator (`withHandle`)

## Dependencies

None
