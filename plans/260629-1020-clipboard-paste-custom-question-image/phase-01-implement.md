---
phase: 1
title: "Implement"
status: completed
priority: P2
dependencies: []
---

# Phase 1: Implement

## Overview

Add an explicit "Paste from clipboard" button below the upload drop-zone. Uses `navigator.clipboard.read()` (Clipboard API). Hidden on touch/mobile devices. Shows an inline confirm prompt if an image is already loaded. Re-uses `handleFileSelect` for 5 MB validation. Add 3 new i18n keys.

## Architecture

```
[Drop zone / click-to-upload]   ← unchanged
[Paste from clipboard button]   ← new, hidden on coarse-pointer devices
```

Mobile detection: `window.matchMedia('(pointer: coarse)').matches` — evaluated once on render via `useState` initialiser (no resize listener needed; viewport doesn't change from coarse to fine mid-session).

Confirm before overwrite: inline `window.confirm()` keeps zero new UI components. Acceptable for an optional image field.

## Related Code Files

- Modify: `apps/web/src/app/components/custom-question-setup.tsx`
- Modify: `apps/web/src/i18n/locales/en/common.json`
- Modify: `apps/web/src/i18n/locales/vi/common.json`

## Implementation Steps

### 1. Add 3 i18n keys to both locales

**`apps/web/src/i18n/locales/en/common.json`** — inside `"customQuestion"`:

```json
"imagePasteBtn": "Paste from clipboard",
"imagePastePermissionDenied": "Clipboard access denied. Please allow clipboard access or use drag & drop.",
"imagePasteConfirm": "Replace the current image with the clipboard image?"
```

**`apps/web/src/i18n/locales/vi/common.json`** — inside `"customQuestion"`:

```json
"imagePasteBtn": "Dán từ clipboard",
"imagePastePermissionDenied": "Không có quyền truy cập clipboard. Vui lòng cho phép quyền truy cập hoặc dùng kéo thả.",
"imagePasteConfirm": "Thay thế hình hiện tại bằng hình từ clipboard?"
```

### 2. Update `custom-question-setup.tsx`

**a) Mobile detection state** (initialised once, no effect needed):

```tsx
const [isTouchDevice] = useState(
  () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
);
```

**b) Paste handler** (async, uses Clipboard API):

```tsx
async function handleClipboardPaste() {
  try {
    const items = await navigator.clipboard.read();
    for (const item of items) {
      const imageType = item.types.find((t) => t.startsWith('image/'));
      if (!imageType) continue;
      const blob = await item.getType(imageType);
      const file = new File([blob], 'clipboard.png', { type: imageType });

      if (imageDataUrl) {
        const ok = window.confirm(t('customQuestion.imagePasteConfirm'));
        if (!ok) return;
      }

      handleFileSelect(file);
      return;
    }
    // No image in clipboard — silently ignore
  } catch {
    setImageError(t('customQuestion.imagePastePermissionDenied'));
  }
}
```

**c) Paste button** — rendered inside the image section, after the drop-zone (or after the preview), only when `!isTouchDevice`:

```tsx
{!isTouchDevice && (
  <Button
    type="button"
    variant="outline"
    size="sm"
    onClick={handleClipboardPaste}
    className="gap-1.5"
  >
    <Clipboard className="size-4" />
    {t('customQuestion.imagePasteBtn')}
  </Button>
)}
```

Add `Clipboard` to the lucide-react import line.

## Success Criteria

- [x] "Paste from clipboard" button visible on desktop, hidden on touch devices.
- [x] Clicking with an image in clipboard sets the preview.
- [x] Clicking with a >5 MB image shows `imageTooBig` error.
- [x] Clicking when clipboard is empty / permission denied shows `imagePastePermissionDenied` error.
- [x] Clicking when an image is already loaded shows confirm prompt; replaces only on OK.
- [x] Existing drag-and-drop and click-to-upload unchanged.
- [x] 3 new i18n keys in both `en` and `vi`.
- [x] `pnpm run typecheck` passes.

## Risk Assessment

- `navigator.clipboard.read()` requires user permission (browser will prompt). On deny → `catch` → shows error string. No silent failure.
- `window.confirm()` is synchronous and blocks JS; acceptable for a low-frequency action on this form.
- SSR safety: `isTouchDevice` check guards against `window` being undefined (the `typeof window !== 'undefined'` guard in the initialiser).
