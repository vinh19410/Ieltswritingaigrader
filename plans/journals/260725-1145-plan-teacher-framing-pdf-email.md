# Journal: Plan teacher framing + rewrite + phonetic + PDF email

**Date:** 2026-07-25  
**Type:** planning (`/ak:plan --github`, scope EXPANSION, mode hard)

## What happened

Created plan `plans/260725-1139-teacher-framing-ux-rewrite-phonetic-pdf-email/` for five product asks under teacher framing. Research + red-team completed. GitHub issue #81 labeled `ready to review`.

## Key decisions

- PDF email = client render + multipart API + Resend (not Chromium).
- Rate limit = Mongo daily counter (Redis not injectable from grading).
- Phonetic strictness = separate `strictPhoneticSchema` on generation only.
- Terms/Privacy AI disclosure carved out from de-AI marketing sweep.
- Rewrite: collocation repair + gate expand text + 90s budget + failureCode enum.

## Artifacts

- Plan + 5 phases
- `plans/reports/researcher-2026-07-25-*.md` (2)
- `plans/reports/red-team-2026-07-25-teacher-framing-ux-rewrite-phonetic-pdf-email.md`
- Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/81

## Next

Cook after human review of issue #81 / plan.
