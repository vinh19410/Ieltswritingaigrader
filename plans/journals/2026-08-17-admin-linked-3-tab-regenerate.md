---
title: Admin linked 3-tab regenerate
date: 2026-08-17
summary: "Issue 220: one section button force-regenerates G then C then E; tests 202/202; ship beta to develop."
---

# Admin linked 3-tab regenerate

# Admin linked 3-tab regenerate

Shipped issue #220 on feat/220-admin-linked-3-tab-regenerate.

One section button on /admin/questions/$id runs sequential POST generate-writing-guide|collocations|sample-essay?force=true. Stop/resume keyed by questionId. In-flight mutex. No new endpoint. GET/PATCH stay 0 AI.

Verified: web typecheck, 202 web tests, API generate 409 guards.

Next: PR to develop, review-pr, merge, watch beta CI.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
