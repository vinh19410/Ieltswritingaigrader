# Clipboard Paste Custom Question Image

**Date**: 2026-06-29 10:44
**Severity**: Medium
**Component**: `apps/web/src/app/components/custom-question-setup.tsx`
**Status**: Resolved

## Context

We added a desktop-only paste-from-clipboard path for the optional reference image in custom question setup. The goal was to reduce friction for users who already have an image copied, without changing the existing upload flow.

## What Changed

- Added a paste button that calls `navigator.clipboard.read()`.
- Read the first image item from the clipboard, then route it through the existing file path.
- If an image already exists, confirm before replacing it.
- Reused `handleFileSelect` so the 5 MB guard and `FileReader` preview logic stay in one place.
- Added locale strings in `apps/web/src/i18n/locales/en/common.json` and `apps/web/src/i18n/locales/vi/common.json`.

## Verification

- `pnpm run typecheck` passed.
- `pnpm --filter @writebuddy/web build` passed.
- Render probes confirmed desktop EN/VI labels.
- Render probes confirmed the button stays hidden on coarse-pointer layouts.

## Decisions

- Kept the clipboard branch thin and reused the upload handler instead of duplicating validation or preview code.
- Gated the control to desktop pointer behavior only. That matches the current UI intent, but it leaves one product question unresolved for hybrid touch laptops.
- Accepted the tester concern: no automated component coverage yet for clipboard-specific branches. That is the weak spot in this change and the part most likely to rot.

## Next

- Add component tests for clipboard success, empty clipboard, replace-confirmation, and image-size rejection branches.
- Decide whether hybrid touch laptops should also hide the button, or whether pointer precision is the right signal.

Unresolved questions:
- Should hybrid touch laptops hide the paste button too, or should they keep desktop behavior when a mouse is present?
