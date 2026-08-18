---
title: "kongming checkpoint — count definition"
created: 2026-08-17
---

# Kongming advice

**GO A.** Không hỏi user.

- Count: `#essays` where `questionId` = hex id. Fail grade vẫn +1.
- Query: page-scoped `$match+$group` + sparse `{questionId:1}`.
- Contract: list item `submissionCount`; không required trên mutation schema.
- Avoid: B graded-only, C unique users, D denormalized counter.
- Next risk: `$in` ObjectId → cột 0; quên index → COLLSCAN; fake DB single-collection.
