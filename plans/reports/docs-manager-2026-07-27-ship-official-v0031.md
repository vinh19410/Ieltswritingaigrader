# Docs reconcile — WriteBuddy v0.0.31 official

## Status

DONE

## Summary

Ship commit already had most authority surfaces current (Last updated 2026-07-27, v0.0.31 note, 07-25 PDF-email stub superseded, PDF removal + deep-link as current). Remaining drift: present-tense 07-22 client PDF export overview rows still read as live product. Minimal supersede stubs applied.

## Authority surfaces

| Surface | Action |
|---------|--------|
| `docs/system-architecture.md` | Changed — 07-22 PDF export overview archived as superseded by 2026-07-26 (07-25 already stubbed in ship) |
| `docs/codebase-summary.md` | Changed — 07-22 PDF export snapshot archived as superseded by 2026-07-26; v0.0.31 official + no current client PDF already present |
| `docs/marketing-overview.md` | Retained — no owner PDF export / PDF product claims |

## Claims (evidence class)

- Current grading delivery = server auto-email deep-link only, no client/server PDF generation — **current evidence** (body of architecture/codebase-summary; 07-26 overview; package `0.0.31`)
- 07-25 client PDF upload + `POST /grading/email-pdf` — **stateful / superseded**
- 07-22 client PDF export — **stateful / superseded** (this pass)
- Marketing does not claim PDF export — **current evidence** (grep: no PDF/export matches)

## Validation

- Confirmed root `package.json` version `0.0.31`
- Confirmed ship commit already set architecture Last updated + v0.0.31 + 07-25 stub
- Grep: marketing has no PDF/export claims
- Body sections already state no client PDF / auto-email deep-link

## Docs impact

minor — overview chronology only; no contract/command/architecture rewrite

## Unresolved questions

None
