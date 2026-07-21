---
title: "Clipboard Paste for Custom Question Image"
description: "Add Ctrl+V paste-from-clipboard support to the optional image upload in the custom question screen."
status: completed
priority: P2
branch: "develop"
tags: [feature, web, ui, i18n]
blockedBy: []
blocks: []
created: "2026-06-29T03:21:51.113Z"
createdBy: "ck:plan"
source: skill
---

# Clipboard Paste for Custom Question Image

## Overview

The custom question screen already supports drag-and-drop and click-to-upload for the optional reference image. This plan adds a third input method: paste from clipboard (Ctrl+V / Cmd+V). When the user copies a screenshot or image and presses paste anywhere on the page while no image is loaded yet, the component captures it, validates size (≤5 MB), and renders the preview — identical behaviour to the existing file-select path.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Implement](./phase-01-implement.md) | Completed |
| 2 | [Test](./phase-02-test.md) | Completed |

## Key Decisions

- **Explicit paste button** below the upload drop-zone (not `window` listener). Uses `navigator.clipboard.read()` (Clipboard API) — user-initiated, no permission surprise.
- **Confirm before overwrite**: if an image is already loaded and user clicks paste, show an inline confirmation (`window.confirm` or a small inline prompt) before replacing.
- **Hide on mobile**: detect coarse-pointer device (`window.matchMedia('(pointer: coarse)')`) and hide the paste button entirely — clipboard API is unreliable on iOS/Android.
- Re-use existing `handleFileSelect` for the 5 MB check and FileReader path.
- New i18n keys: `imagePasteBtn`, `imagePastePermissionDenied`, `imagePasteConfirm`. No change to `imageDropHint`.

## Acceptance Criteria

- [x] "Paste from clipboard" button appears below the upload zone on desktop.
- [x] Button is hidden on mobile/touch devices.
- [x] Clicking button with an image in clipboard sets the preview.
- [x] Clicking button with a >5 MB image shows `imageTooBig` error.
- [x] Clicking button when clipboard has no image / access denied shows `imagePastePermissionDenied` error.
- [x] If an image is already loaded, clicking paste shows a confirm prompt; only replaces on confirmation.
- [x] Existing drag-and-drop and click-to-upload remain functional.
- [x] New i18n keys present in both `en` and `vi` locales.
- [x] `pnpm run typecheck` passes.
