---
title: "Custom Profile Edit Component Migration"
description: "Replace Clerk's built-in UserProfile component with a custom profile editing form using useUser() hook"
status: done
priority: P2
branch: "main"
tags: [frontend, clerk, profile]
blockedBy: []
blocks: []
created: "2026-06-04T11:40:09.979Z"
createdBy: "ck:plan"
source: skill
---

# Custom Profile Edit Component Migration

## Overview

Migrate from Clerk's `<UserProfile>` built-in component to a custom profile edit form. The project already uses custom sign-in/sign-up forms — this brings profile editing in line with that pattern, giving full UI control over the profile page.

Current state: `apps/web/src/routes/_app/profile.tsx` renders `<UserProfile routing="hash" />` + `<UserSettingsForm />`.

Target state: Replace `<UserProfile>` with a custom form component that handles:
- First name / last name editing
- Profile avatar display (read-only, Clerk manages avatar via their dashboard)
- Email display (read-only)
- Uses existing shadcn/ui components consistent with sign-up form style

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Implement Custom Profile Form](./phase-01-implement-custom-profile-form.md) | Done |
| 2 | [Update Profile Route](./phase-02-update-profile-route.md) | Done |
| 3 | [Cleanup and Typecheck](./phase-03-cleanup-and-typecheck.md) | Done |

## Dependencies

None — self-contained frontend change using existing Clerk SDK hooks.
