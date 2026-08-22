---
title: "Task 1 question image zoomable lightbox (issue #234, beta ship)"
date: 2026-08-22
summary: "Zoom/pan lightbox thay Dialog fit-width: pure math helpers (clampScale/computeZoomOffset/clampOffset) + ZoomableImageDialog (wheel+ctrl-wheel trackpad, pinch midpoint-delta, double-tap, pan clamp, toolbar). Red-team 12 findings applied; code-review 2 Important fixed (offsetWidth vs getBoundingClientRect under transform; wheel preventDefault trong touch-linger). 218/218 tests, typecheck sạch. Manual gesture check deferred to beta verification."
---

# Task 1 question image zoomable lightbox (issue #234, beta ship)

Zoom/pan lightbox thay Dialog fit-width: pure math helpers (clampScale/computeZoomOffset/clampOffset) + ZoomableImageDialog (wheel+ctrl-wheel trackpad, pinch midpoint-delta, double-tap, pan clamp, toolbar). Red-team 12 findings applied; code-review 2 Important fixed (offsetWidth vs getBoundingClientRect under transform; wheel preventDefault trong touch-linger). 218/218 tests, typecheck sạch. Manual gesture check deferred to beta verification.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
