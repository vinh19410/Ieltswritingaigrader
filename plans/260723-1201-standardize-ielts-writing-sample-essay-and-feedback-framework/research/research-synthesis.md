# Research synthesis — IELTS writing framework

## Summary

- Sample cache is one Mongo variant by `questionId`; no framework/source identity. Importer `contentHash` is broader than sample semantics because it also includes title/source metadata. Public sample response has only question, sections and generated time.
- Grading/rewrite rules from issue #54 are already merged. New work extends, not duplicates, those constants/tests.
- Rewrite uses original bands as optional baseline and returns cached snapshots without prompt-version identity.
- Existing evals cover band/quote/count metrics but not semantic idea development or Task 1 type compliance.

## Recommended Direction

1. Centralize Task 1/2 rules in pure helpers.
2. Use Task 1 published visual multimodally for sample and standard-question rewrite; custom/missing-visual rewrite is explicitly source-completeness unverifiable.
3. Add deterministic structural validation and one request-wide bounded repair retry for fresh sample/rewrite only; provider retries disabled.
4. Stage sample cache by framework version + sample-specific source hash; make public GET cache-only, activate atomically, preserve legacy rollback cache and use finite web revalidation.
5. Extend existing eval runner with surface-discriminated adapters, structured judge, reproducible baseline hashes and non-zero gate command.

## Evidence

- `apps/api/src/writing-questions/sample-essay.service.ts:22,63,74`
- `apps/api/src/writing-question-importer/create-writing-question-content-hash.ts:4`
- `packages/contracts/src/sample-essay-contracts.ts:9`
- `apps/api/src/grading/grading-prompt-builder.ts:129,142,227`
- `apps/api/src/grading/grading-rewrite-prompt-builder.ts:29,53`
- `apps/api/src/grading/grading-generated-rewrite-response.ts:42,54,62`
- `apps/api/src/grading-evals/run-grading-eval.ts:31`
- `apps/api/src/grading-evals/grading-eval-metrics.ts:204`

## Risks

- Sentence segmentation false rejects: lock tested convention.
- Public cold generation creates cost/rollback risk: use cache-only reads, staged prewarm, atomic activation, finite web revalidation, bounded repair and revision-safe CAS.
- Task 1 without the visual necessarily risks fabricated/omitted data.
- Keyword semantic metrics create false confidence: structured judge + negative controls.
- Same-model judge bias: different judge model or teacher spot-check.

## Unresolved Questions

None — user thresholds and scope are treated as validated decisions in `plan.md`.
