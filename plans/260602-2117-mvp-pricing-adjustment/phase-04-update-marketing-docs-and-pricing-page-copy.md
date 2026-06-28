---
phase: 4
title: "Update marketing docs and pricing page copy"
status: pending
priority: P2
effort: "1h"
dependencies: [2]
---

# Phase 4: Update marketing docs and pricing page copy

## Overview

Sync all marketing documentation to reflect the new pricing model. Update `docs/marketing-overview.md`, `docs/competitive-analysis.md`, and `docs/customer-personas.md` with final pricing figures.

## Related Code Files

- Modify: `docs/marketing-overview.md`
- Modify: `docs/competitive-analysis.md`
- Modify: `docs/customer-personas.md`

## Implementation Steps

1. Update `docs/marketing-overview.md` → Pricing Model table:
   ```markdown
   | Tier | Features | Price |
   |------|----------|-------|
   | Free | 3 gradings/day, band score cơ bản | 0đ |
   | Student | Unlimited gradings, full feedback, drills, guides | 59,000đ/tháng |
   | Student Annual | Same as Student | 499,000đ/năm (~42k/mo) |
   | Pro (sắp ra mắt) | + Vietnamese explanations, detailed analysis, history | 119,000đ/tháng |
   | Center/B2B | Multi-student dashboard, batch grading, API | Custom |
   ```

2. Update `docs/competitive-analysis.md` positioning matrix:
   - Change WriteBuddy price from "79-149k" to "59-119k VND/mo"
   - Update price axis in ASCII chart

3. Update `docs/customer-personas.md`:
   - Minh Anh tier: "Student (59k VND/mo)"
   - Quoc Huy tier: "Pro (119k VND/mo — sắp ra mắt)" with note to use Student tier at launch
   - Thanh Tam tier: "Free → Student (59k VND/mo)"

4. Update summary matrix table with new prices.

## Success Criteria

- [ ] `marketing-overview.md` pricing table matches implementation
- [ ] `competitive-analysis.md` price references updated (59-119k)
- [ ] `customer-personas.md` tier prices aligned
- [ ] No references to old $9.99/$19.99/$39.99 USD pricing in docs
- [ ] No references to old 79k/149k prices remain
