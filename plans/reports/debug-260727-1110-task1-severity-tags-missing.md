# Debug — Task 1 errors missing severity tags (critical|major|minor|low)

Date: 2026-07-27 | Type: debug

## Symptom

After grading Task 1, results page `/results` shows errors under **LỖI THEO TIÊU CHÍ** with strike-through + correction + Vietnamese explanation, but **no severity tag**.

## Root cause (verified)

Feature from PR #96 is present (schema, taxonomy fill, UI badge). Failure is enforcement gap + UI hide rule:

1. **Prompt asks for `errorType` + `severity`, but validator did not require them.**
   - `validateGeneratedGradingResponse` only checked rewrite/guidance when severity was already `critical|major`.
   - Model could omit both fields → response still accepted → stored errors have `severity: undefined`.
2. **Taxonomy fill only runs when `errorType` is a known code.**
   - Missing / unknown `errorType` → severity stays undefined.
   - `OTHER` fills `severity: low`.
3. **UI hid badges for missing + `low`.**
   - `shouldShowSeverityBadge` returned false for `undefined` and `low`.
   - Letter-only badge (`C`/`M`/`m`) also easy to miss even when present.

Reproduction (pre-fix):

| Case | Input | Result |
|---|---|---|
| A | no severity, no errorType | ACCEPTED, severity null → no badge |
| B | errorType=OTHER | ACCEPTED, severity=low → no badge (hidden) |
| C | errorType=PLURAL (unknown) | ACCEPTED, severity null → no badge |
| D | errorType=WORD_FORM | ACCEPTED, severity=minor → badge "m" |

Screenshot errors (plural `male`→`males`, wordy comparison) fit A/B/C — taxonomy has no dedicated NUMBER/WORDINESS codes.

## Fix applied

1. **Enforcement** (`packages/contracts/src/grading-generated-response-enforcement.ts`): Task 1 every example must have non-empty `errorType` and `severity` (after taxonomy fill). Missing → reject → existing retry path.
2. **UI**: show badges for all four levels including `low`; render full word (`critical`/`major`/`minor`/`low`) instead of single letter.
3. Tests updated in contracts + API validation + web severity helpers.

## Verification

- contracts enforcement tests: 21 pass
- API `grading-response-validation.test.ts`: 14 pass
- web `grading-error-severity.test.ts`: 8 pass
- Post-fix: Case A now REJECTED with `errorType required`
- Post-fix: WORD_FORM + OTHER accepted with severities `minor` + `low`

## Notes

- Current graded result in UI was already persisted without severity; **re-grade** needed to see tags.
- Nest API must pick up rebuilt `@writebuddy/contracts` (rebuild done this session).
- Optional follow-up: expand taxonomy with NUMBER_AGREEMENT / WORDINESS so model less often falls to OTHER→low.

## Unresolved questions

- None for the missing-tag bug. Taxonomy expansion is enhancement, not blocker.
