---
phase: 1
title: "Prepare Word Lists"
status: pending
effort: "1h"
priority: P2
dependencies: []
---

# Phase 1: Prepare Word Lists

## Overview

Curate a 5000-word IELTS vocabulary list from established academic/IELTS sources. Store as a simple JSON array file in the scripts directory.

## Requirements

- 5000 unique English words relevant to IELTS Academic Writing
- Words spanning all band levels (B5-6 through B8-9)
- No duplicates, no proper nouns, no slang

## Word Sources (merge & deduplicate)

1. **AWL (Academic Word List)** — 570 word families (~3000 forms)
2. **Oxford 5000** — filtered for B2+ levels
3. **IELTS-specific word lists** — from public GitHub repos and educational resources
4. **Academic collocations** — top frequency academic verbs/nouns/adjectives

## Architecture

```
apps/api/src/scripts/
├── seed-vocabulary-cache.ts          # Main seed script (Phase 2)
└── data/
    └── ielts-word-list.json          # ["abandon", "abstract", ...]
```

## Implementation Steps

1. Create `apps/api/src/scripts/data/` directory
2. Compile word list from sources:
   - Start with AWL 570 headwords
   - Add Oxford 5000 B2/C1/C2 words (filter out A1/A2/B1)
   - Add common IELTS topic vocabulary (environment, education, technology, health, society)
   - Merge, deduplicate, sort alphabetically
3. Save as `ielts-word-list.json` — simple string array
4. Validate: no duplicates, all lowercase, trimmed, 1-50 chars

## Success Criteria

- [ ] `ielts-word-list.json` contains exactly ~5000 words
- [ ] All words are lowercase, trimmed, no duplicates
- [ ] Words cover broad IELTS writing topics
- [ ] File is valid JSON array of strings

## Risk Assessment

- Risk: word list too large/small after dedup → mitigation: target 5000±200, acceptable range
- Risk: some words too basic (the, is, a) → mitigation: filter by academic frequency
