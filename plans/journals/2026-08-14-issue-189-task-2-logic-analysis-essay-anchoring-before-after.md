---
title: "Issue 189: Task 2 logic analysis essay anchoring + before/after strip"
date: 2026-08-14
summary: "Red-teamed plan (15 findings applied) implemented via vibe pipeline: 3 optional contract fields with empty->undefined preprocess (flawType pattern), Task 2 prompt rewrite (essayQuote verbatim anchor, student-noun chains, De bai hoi pattern, few-shot anti-copy, token contingency), runtime alignment drops paraphrased quotes, web blockquote + comparison strip hidden for legacy data. Task 1 prompt md5 byte-identical. 1003 tests pass (+21), review 9.5/10 auto-approve, kongming GO x2. Key lesson: min(1) on optional model-emitted fields is a reject-loop trap - preprocess-empty->undefined is the codebase pattern; also rebase-first when a sibling plan lands mid-flight (PR #190 touched rewrite builder, zero conflicts)."
---

# Issue 189: Task 2 logic analysis essay anchoring + before/after strip

Red-teamed plan (15 findings applied) implemented via vibe pipeline: 3 optional contract fields with empty->undefined preprocess (flawType pattern), Task 2 prompt rewrite (essayQuote verbatim anchor, student-noun chains, De bai hoi pattern, few-shot anti-copy, token contingency), runtime alignment drops paraphrased quotes, web blockquote + comparison strip hidden for legacy data. Task 1 prompt md5 byte-identical. 1003 tests pass (+21), review 9.5/10 auto-approve, kongming GO x2. Key lesson: min(1) on optional model-emitted fields is a reject-loop trap - preprocess-empty->undefined is the codebase pattern; also rebase-first when a sibling plan lands mid-flight (PR #190 touched rewrite builder, zero conflicts).

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
