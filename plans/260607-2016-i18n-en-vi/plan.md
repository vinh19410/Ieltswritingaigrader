---
title: "i18n Implementation: English & Vietnamese"
description: "Add react-i18next to WriteBuddy web app with EN/VI locale support, localStorage persistence, and language switcher in AccountMenu."
status: completed
priority: P2
branch: "main"
tags: ["i18n", "web"]
blockedBy: []
blocks: []
created: "2026-06-07T13:21:28.115Z"
createdBy: "ck:plan"
source: skill
---

# i18n Implementation: English & Vietnamese

## Overview

Triển khai react-i18next cho WriteBuddy web app (`apps/web`), hỗ trợ tiếng Anh và tiếng Việt. Default locale là `vi`. Language preference lưu trong localStorage. Scope: UI strings only — IELTS question content và AI grading output không dịch.

Reference: `plans/reports/brainstorm-260607-2016-i18n-en-vi-report.md`

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Infrastructure & Setup](./phase-01-infrastructure-setup.md) | Pending | 1d |
| 2 | [Core UI Strings](./phase-02-core-ui-strings.md) | Pending | 2d |
| 3 | [Feature Pages Strings](./phase-03-feature-pages-strings.md) | Pending | 3d |
| 4 | [Edge Cases & Polish](./phase-04-edge-cases-polish.md) | Pending | 1d |

## Key Decisions

- **Library**: react-i18next (i18next ecosystem)
- **Storage**: localStorage key `'locale'`
- **Default**: `vi`
- **Fallback**: `en`
- **Namespaces**: common, nav, onboarding, tracking, submission, auth
- **Language switcher**: inside `AccountMenu` dropdown

## Out of Scope

- IELTS question content (always English)
- AI grading feedback text
- NestJS API error messages
- Sentry error strings
