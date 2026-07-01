---
title: "Full Test Session Redesign - Exam-like UI"
description: "Redesign FullTestSession to mirror real IELTS exam layout: left frame shows prompt only, right frame has a single textarea + word count, resizable panels, tab buttons at bottom to switch Task 1 / Task 2."
status: completed
priority: P2
branch: "develop"
tags: [ui, full-test]
blockedBy: []
blocks: []
created: "2026-07-01T02:55:42.983Z"
createdBy: "ck:plan"
source: skill
---

# Full Test Session Redesign - Exam-like UI

## Overview

Replace the current `FullTestSession` layout (which embeds the full `EssaySubmission` component
with structured sections, writing guide, collocation panel, etc.) with a minimal exam-like
split-panel UI:

- **Left panel** — question prompt (read-only, scrollable)
- **Right panel** — single `<textarea>` + live word count
- **Resize handle** — existing `ResizablePanelGroup` kept
- **Bottom tab bar** — Task 1 / Task 2 tabs + Submit All button
- **Timer** — stays in top header, unchanged

Only `full-test-session.tsx` changes meaningfully. i18n files need one new key: `fullTest.session.essayPlaceholder`.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Redesign full-test-session](./phase-01-redesign-full-test-session.md) | Completed |
| 2 | [Update i18n keys](./phase-02-update-i18n-keys.md) | Completed |
| 3 | [Typecheck verification](./phase-03-typecheck-verification.md) | Completed |

## Dependencies

Phase 2 can run in parallel with Phase 1 (both are quick). Phase 3 gates on both.

## Validation Log

### Session 1 — 2026-07-01
**Trigger:** `/ck:plan validate` before implementation
**Questions asked:** 2

#### Questions & Answers

1. **[Architecture]** Task 1 questions can have an imageUrl. How should the left panel handle them?
   - Options: Show image below prompt | Text only | Separate area
   - **Answer:** Show image below prompt (Recommended)
   - **Rationale:** Mirrors real exam experience; chart/map images are part of Task 1 prompt content

2. **[Architecture]** ResizablePanelGroup direction on mobile — horizontal always or responsive?
   - Options: Stack vertically on mobile | Always horizontal
   - **Answer:** Stack vertically on mobile (Recommended)
   - **Rationale:** Consistent with current EssaySubmission behavior; prevents crushed panels on small screens

#### Confirmed Decisions
- Task 1 image: render `<img>` below prompt text in left panel when `question.imageUrl` is present
- Mobile layout: use `useMediaQuery("(min-width: 1024px)")` → `direction="horizontal"` on lg+, `direction="vertical"` on smaller

#### Action Items
- [x] Phase 1 updated: left panel renders image when present
- [x] Phase 1 updated: ResizablePanelGroup direction is responsive via useMediaQuery

#### Impact on Phases
- Phase 1: two implementation steps updated (image rendering + responsive direction)

### Session 2 — 2026-07-01
**Trigger:** Implementation sync-back after feature completion
**Completed work:** FullTestSession rewritten to exam-like split layout; i18n placeholder key added in en/vi; validation ran clean

#### Verification
- `pnpm run typecheck` passed
- `pnpm run check` passed; blog package only showed pre-existing Astro hints
- Tester: `DONE_WITH_CONCERNS` only because no dedicated automated full-test interaction tests exist
- Debugger: `DONE`, no patch-induced runtime regression found
- Code reviewer: initial accessibility issue fixed; re-review `DONE` with no findings
