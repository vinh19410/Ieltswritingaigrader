---
title: "Analysis — wrap writing-guide labels on iPad"
created: 2026-08-16
---

# Analysis

## Scope Challenge

- Existing code: 3-col submit (`lg` 1024, 22/56/22) shipped in `260816-1558`. Overflow is CSS in `LabeledHint` / `IdeaChain`, not layout helper.
- Requested scope: iPad wrap-to-fit; desktop keep current row. Deliver in full.
- Complexity: 2 files, 0 new abstractions, 2 phases.
- Selected mode: HOLD SCOPE. Auto mode: FAST.

## Cause

Verified:

- `LabeledHint` `flex` + `w-32 shrink-0`, text no `min-w-0` — `writing-guide-section-primitives.tsx:28-36`
- Same row in `IdeaChain` (`w-16`) — `writing-guide-panel.tsx:244-251`
- Header `flex items-center` + badge — `writing-guide-panel.tsx:91-105`
- Group `overflow-hidden` — `EssaySubmission.tsx:301-303` clips overflow
- Guide default 22% — Mini 1024 → 225px pane; label 128 + gap leaves ~50–80px

Screenshot: Task 1 "PARAPHRASE ĐỀ" / "ĐỊNH HƯỚNG" sit beside long hints; text clips at pane edge.

## Decision

Kongming 2026-08-16: GO. Approach **B** container query on guide pane. Threshold `@min-[272px]/guide` (between Pro 11 ~263 and desktop 1280 ~282). Not viewport `xl` (blind to resize; Pro 11 stays row). Not always-stack (rejects desktop row).

## Out of scope

Layout helper / 22/56/22 / `minSize`. DeviceGuard. Full Test exam pane. Collocation panel. Label copy. New row primitive. Playwright farm. `@3xs` as breakpoint.
