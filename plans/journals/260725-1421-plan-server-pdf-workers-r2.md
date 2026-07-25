---
date: 2026-07-25
title: Plan server PDF Workers + R2 link email
---

# Plan: server PDF via CF Workers + R2 public link email

## Context

User chose EXPANSION then narrowed delivery: PDF for download on public R2; email = HTML + R2 link; generate async post-grade; engine = Workers + @react-pdf.

## What happened

- Scaffolded `plans/260725-1354-server-side-grading-pdf-pipeline/`
- Locked product/tech decisions after interview
- Red-team subagents failed (API limit); controller red-team applied 6 findings
- GitHub issue #83 labeled `ready to review`

## Decisions

- Separate `GRADING_PDF_PUBLIC_URL` from image `R2_PUBLIC_URL`
- Email ensure-wait before send; Full Test enqueue once
- No BullMQ; no Chromium in API

## Next

`/ak:cook` on plan after human review, or `/ak:plan validate` if more interview needed.
