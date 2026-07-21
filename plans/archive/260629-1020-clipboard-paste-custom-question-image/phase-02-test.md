---
phase: 2
title: "Test"
status: completed
priority: P2
dependencies: [1]
---

# Phase 2: Test

## Overview

Run typecheck and manual smoke-test to confirm clipboard paste works end-to-end without breaking existing upload paths.

## Implementation Steps

1. Run `pnpm run typecheck` — must pass with zero errors.
2. Start dev server: `pnpm run dev`.
3. Navigate to question selection → "Đề custom" tab (desktop browser).
4. Confirm "Paste from clipboard" button is visible below the drop-zone.
5. Copy a screenshot to clipboard (macOS: Cmd+Shift+4 → space → click window).
6. Click the paste button — browser may prompt for clipboard access; allow it.
7. Image preview should appear.
8. Click X to remove the image. Click paste again — should work again.
9. Copy a >5 MB image; click paste — `imageTooBig` error should appear.
10. Copy plain text; click paste — button should either silently do nothing or show permission error (no crash).
11. Load an image; click paste with a different image in clipboard — confirm dialog appears; click Cancel → image unchanged; click OK → image replaced.
12. Open browser DevTools → toggle device emulation (coarse pointer) → reload → paste button must be hidden.
13. Drag-and-drop and click-to-upload still work normally.
14. Switch locale to EN and VI in settings; verify `imagePasteBtn`, `imagePastePermissionDenied` render correctly in both.

## Success Criteria

- [x] `pnpm run typecheck` passes.
- [x] Paste button visible on desktop, hidden on touch/mobile emulation.
- [x] Clicking paste sets image preview correctly.
- [x] >5 MB clipboard image shows `imageTooBig` error.
- [x] Permission denied shows `imagePastePermissionDenied` error.
- [x] Confirm dialog appears when an image is already loaded; cancel = no change, OK = replace.
- [x] Drag-and-drop and click-to-upload unaffected.
- [x] 3 new i18n keys render correctly in both `en` and `vi`.
