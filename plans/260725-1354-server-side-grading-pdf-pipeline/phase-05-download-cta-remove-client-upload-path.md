---
phase: 5
title: "Download CTA → public R2 URL"
status: pending
priority: P1
effort: "4h"
dependencies: [3]
---

# Phase 5: Download CTA → public R2 URL

## Overview

Nút tải PDF: auth ensure (nếu chưa có) → mở/redirect **public R2 URL**. Gỡ client html2canvas download path.

## Requirements

- Functional: signed-in owner; ensure-if-missing; then `window.open(publicUrl)` or anchor download
- Hide for guest/shared/readOnly (unchanged visibility rules)
- Full Test uses session id

## Related Code Files

- Modify: `grading-result-export-button.tsx`, `api-client.ts`
- Flag-off (do not delete): client `renderAndDownloadGradingPdf` product usage
- Tests: visibility + ensure-then-open mock + fallback path when the flag is off

## Implementation Steps

1. API client `ensureGradingPdf` → `{ publicUrl }`.
2. Export button uses ensure + navigate to publicUrl when the server path is enabled.
3. Keep html2canvas download as the fallback branch taken when the server path is disabled or ensure fails.
4. Update i18n strings if needed.

## Success Criteria

- [ ] With the server path enabled, download does not POST PDF bytes to API.
- [ ] Browser receives file from R2 URL.
- [ ] Missing artifact triggers generate then link.
- [ ] With the server path disabled, the existing client download still works unchanged.

## Security Considerations

- Ensure still auth+ownership before revealing URL (even though URL is public).
