---
title: Collocations Vietnamese Meaning
created: 2026-06-28
type: technical-journal
---

# Collocations Vietnamese Meaning

## Context

The collocation panel used English-only string items. The new product need: show a short Vietnamese meaning beside each English phrase.

## What Happened

- Changed shared collocation contracts from `items: string[]` to `{ phrase, meaning }[]`.
- Updated API prompts to request object-shaped collocation items.
- Added strict parsing for generated and cached collocation groups, so malformed or legacy data does not get returned as valid new-contract data.
- Updated web fallback groups and badge rendering to show English phrase first and Vietnamese meaning below.
- Made copy action phrase-only, keyboard-accessible via `button`, and guarded clipboard failures.

## Decisions

- Rejected legacy cache at the API boundary and regenerate instead of serving old-shape data.
- Kept generic web fallback guard as defense because the web fetch path still trusts raw JSON.
- Kept fallback data in the component for now; file is slightly over 200 lines mostly due literals, but splitting only literal data felt unnecessary for this small feature.

## Verification

- `pnpm --filter @writebuddy/api typecheck`
- `pnpm --filter @writebuddy/web typecheck`
- `pnpm run check`

## Next

- Add focused tests for API parser/cache validation and web fallback rendering.
