---
title: Fix writing-guide English leak phases 1-2
date: 2026-08-18
summary: Harden guide prompts + generate-path Vietnamese check; localize student chrome. Phase 3 force c2 after deploy.
---

# Fix writing-guide English leak phases 1-2

## What happened
Issue #225: prod Task 1 pie cache served 100% English teacher hints. Root cause was bilingual prompt (English user line + few-shot) plus a parser that only blocks foreign script.

Implemented Lock A phases 1–2 on `fix/writing-guide-english-leak`:
- `checkGuideTeacherLanguage` + `validateGeneratedWritingGuide` on generate validate and admin PATCH only
- parse / freshness unchanged so current-stamp English cache still hits (no 503 loop)
- Prompt user line + few-shot values Vietnamese; repair `not_vietnamese`; unknown codes not echoed
- Student chrome localized; `Body 1`/`Body 2` kept
- `GUIDE_SCHEMA_VERSION` still `2026-08-16-v1`

## Evidence
- API focused tests 115/115; language-check 8/8 after TS fixture fix
- API `tsc --noEmit` green; web wrap test 5/5
- EN cache-hit does not `updateOne`; generate EN×2 throws `not_vietnamese` and does not persist

## Next steps
Phase 3 after beta API SHA is live: canary unpublished draft, snapshot c2, force only `6a156b2648e1713b2ca370c2`, verify with curl. Do not public-GET recover on 503.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
