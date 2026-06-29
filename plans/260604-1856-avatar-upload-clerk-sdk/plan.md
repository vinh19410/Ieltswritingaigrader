---
title: "Avatar Upload via Clerk SDK"
description: "Allow users to change their profile avatar using Clerk's setProfileImage API — frontend-only, no backend changes"
status: pending
priority: P2
branch: "main"
tags: [profile, avatar, clerk]
blockedBy: []
blocks: []
created: "2026-06-04T11:59:47.913Z"
createdBy: "ck:plan"
source: skill
---

# Avatar Upload via Clerk SDK

## Overview

Add avatar upload/change capability to the custom profile form. Clerk SDK provides `user.setProfileImage({ file })` which uploads directly to Clerk's CDN — no backend API, storage infrastructure, or DB changes required.

## Approach

- Use Clerk's `user.setProfileImage({ file: File })` to upload
- Use Clerk's `user.setProfileImage({ file: null })` to remove
- Add a clickable overlay on the existing avatar in `custom-profile-form.tsx`
- Hidden file input triggered by click, accepts image types only
- Client-side validation: file type (image/*), max size (10MB per Clerk limit)
- Show loading state during upload
- Toast feedback on success/error

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Implement Avatar Upload UI](./phase-01-implement-avatar-upload-ui.md) | Pending |
| 2 | [Test and Verify](./phase-02-test-and-verify.md) | Pending |

## Dependencies

None — Clerk SDK (`@clerk/clerk-react`) already installed and configured.

## Validation Log

### Questions & Decisions (Session 1)

| # | Topic | Decision | Rationale |
|---|-------|----------|-----------|
| 1 | Image crop | Direct upload, no crop | Simpler UX; Clerk CDN handles resizing |
| 2 | Remove avatar | Upload only, no remove button | Simplicity; avatar can only be replaced |
| 3 | File size limit | 10MB | Matches Clerk's server-side limit |

### Verification Results
- Claims checked: 3
- Verified: 3 | Failed: 0 | Unverified: 0
- Tier: Light
- `user.setProfileImage({ file })` confirmed in Clerk docs (v5.61.3+)
- `lucide-react` Camera icon confirmed available
- Single file modification (`custom-profile-form.tsx`) confirmed correct target
