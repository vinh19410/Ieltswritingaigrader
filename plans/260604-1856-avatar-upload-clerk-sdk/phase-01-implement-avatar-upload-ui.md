---
phase: 1
title: "Implement Avatar Upload UI"
status: pending
priority: P2
effort: "1h"
dependencies: []
---

# Phase 1: Implement Avatar Upload UI

## Overview

Add avatar upload interaction to the existing `custom-profile-form.tsx`. The avatar becomes clickable with a camera/edit overlay. Clicking opens a file picker; selected image uploads via Clerk SDK.

## Requirements

- Functional: user can click avatar to select image, upload replaces current avatar
- Non-functional: max 10MB file size, image/* types only, responsive overlay

## Architecture

Frontend-only change. Flow:
1. User clicks avatar → hidden `<input type="file">` triggered
2. Client validates file type + size
3. Calls `user.setProfileImage({ file })` (Clerk SDK)
4. Clerk uploads to their CDN, returns updated `imageUrl`
5. UI refreshes automatically (Clerk's `useUser` reactivity)

## Related Code Files

- Modify: `apps/web/src/app/components/custom-profile-form.tsx`

## Implementation Steps

1. Add a hidden `<input type="file" accept="image/*">` with a ref
2. Wrap the Avatar in a clickable container with hover overlay (camera icon from lucide-react)
3. Add `isUploading` state
4. On file select:
   - Validate file.type starts with `image/`
   - Validate file.size <= 10MB (10 * 1024 * 1024)
   - Set `isUploading = true`
   - Call `await user.setProfileImage({ file })`
   - Toast success, catch errors with toast.error
   - Set `isUploading = false`
5. Show spinner overlay on avatar while uploading
6. Disable file picker while `isSaving` or `isUploading`

## Success Criteria

- [ ] Clicking avatar opens file picker
- [ ] Selected image uploads and avatar updates immediately
- [ ] Invalid file type shows error toast
- [ ] File > 10MB shows error toast
- [ ] Loading spinner displays during upload
- [ ] No backend changes needed

## Risk Assessment

- Low risk: Clerk handles all storage/CDN, no infra to manage
- Edge case: very slow upload on poor connection — spinner provides feedback
