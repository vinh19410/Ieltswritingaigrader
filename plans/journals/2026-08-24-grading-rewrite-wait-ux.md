# Journal — Grading rewrite wait UX

Date: 2026-08-24
Issue: #242
Branch: feat/grading-rewrite-wait-ux

## Shipped

Phase 1+2+3+5. Phase 4 skipped (no 7-day median tokens).

- Overlay progress + skeleton; no backdrop-blur; editor readOnly while grading
- Rewrite progress panel; overdue 75s
- Full-test Promise.all; reservation.cost leftover; t2 fail does not refund
- Authenticated POST /telemetry/wait-event; reuse ai_usage_logs

## Decisions

- Keep throw on task1 fail (no task1Error)
- Auth on wait-event (upgrade from plan no-auth)
- JSON body; Authorization already forces CORS preflight

## Advice

kongming MCP failed (unknown provider gpt-5.6-sol). Host Grok: same-model counsel not pinned. Gates continued without Fable/Sol.
