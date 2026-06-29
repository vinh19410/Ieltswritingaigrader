---
phase: 1
title: "Enable Clerk Dashboard Setting"
status: pending
effort: "5m"
dependencies: []
---

# Phase 1: Enable Clerk Dashboard Setting

## Overview

Enable "First and last name" in Clerk Dashboard so the API accepts these fields during sign-up.

## Implementation Steps

1. Go to **Clerk Dashboard** → **User & Authentication** → **Email, Phone, Username** (or **Personal Information**)
2. Toggle **"First and last name"** to **Required** (hoặc Optional nếu muốn không bắt buộc)
3. Save

## Success Criteria

- [ ] Clerk Dashboard shows "First and last name" enabled
- [ ] `signUp.create({ firstName, lastName, ... })` no longer returns "unsupported field" error
