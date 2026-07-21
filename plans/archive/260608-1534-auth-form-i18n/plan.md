---
title: "Auth form i18n - wire sign-in/sign-up to useTranslation"
description: "Auth forms (sign-in, sign-up) display hardcoded English strings. Need to add translation keys to auth.json and wire useTranslation in both components."
status: done
priority: P2
branch: "main"
tags: ["i18n", "auth"]
blockedBy: []
blocks: []
created: "2026-06-08T08:35:53.115Z"
createdBy: "ck:plan"
source: skill
---

# Auth form i18n - wire sign-in/sign-up to useTranslation

## Overview

Both `custom-sign-in-form.tsx` and `custom-sign-up-form.tsx` use hardcoded English text throughout. The i18n system (`react-i18next` + `i18next-browser-languagedetector`) is already set up with `vi` as the default locale, and `auth.json` exists for both `en` and `vi` — but only has `landing`/`footer` keys. No form keys exist yet.

Fix: add `signIn`, `signUp`, and `verify` sections to both locale `auth.json` files, then replace all hardcoded strings in the two form components with `t()` calls.

## Phases

| Phase | Name | Status |
|-------|------|--------|
| 1 | [Add auth form translation keys](./phase-01-add-auth-form-translation-keys.md) | Pending |
| 2 | [Wire useTranslation in sign-in form](./phase-02-wire-usetranslation-in-sign-in-form.md) | Pending |
| 3 | [Wire useTranslation in sign-up form](./phase-03-wire-usetranslation-in-sign-up-form.md) | Pending |

## Key Files

- `apps/web/src/i18n/locales/en/auth.json`
- `apps/web/src/i18n/locales/vi/auth.json`
- `apps/web/src/app/components/auth/custom-sign-in-form.tsx`
- `apps/web/src/app/components/auth/custom-sign-up-form.tsx`

## Dependencies

Phase 2 and 3 depend on Phase 1 (keys must exist before wiring).
