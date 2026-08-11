---
title: Port PR162 image-upload plan (develop lag)
date: 2026-08-11
summary: "Diagnosed develop lag vs main PR #162; cancelled greenfield plan; new port plan + issue #165"
---

# Port PR162 image-upload plan (develop lag)

## Context
User: popup Sửa câu hỏi vẫn hiện Image URL — /ak-plan --github --advice.

## Diagnosis
Feature đã ship main PR #162 (#161 closed). develop lag: còn Image URL input; không uploadImage; có GPT Image 2 #164. Deploy API chỉ main → prod OK.

## Decisions
- Cancel greenfield plan 260810-2012.
- New plan port: plans/260811-1340-port-pr162-image-upload-from-main-to-develop
- Strategy: cherry-pick a5d0cc14 + 832ffa9a; hand-merge service + mutations keep GPT.
- GH issue #165 ready to review.

## Risks
Resolve service lấy full main → mất GPT. Bỏ 832ffa9a → revert hazard sau manual upload.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
