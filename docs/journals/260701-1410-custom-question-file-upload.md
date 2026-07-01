---
Date: 2026-07-01 14:10
Severity: Medium
Component: custom question submission + file grading
Status: Resolved
---

# Custom Question File Upload

## Context

Custom question entry was too rigid. We had 4 structured fields where one essay box should have been enough, and file-based prompts were still split across awkward image-only paths. That mismatch made the flow noisy and brittle.

## What Changed

- Replaced the structured custom-question fields with a single essay textarea and total word count.
- Added a combined upload card/button for image, PDF, and DOCX inputs.
- File selection now hides the textarea; remove restores typed input.
- Added `POST /grading/from-file` plus `FileExtractionService` to extract text before the existing grading path.
- Added file-specific shared contracts, quota release filter, Multer limits/override, file submission state and revision handling, and i18n copy.
- Fixed the privacy/security issues that left raw data too visible in git and exposed external/raw filenames.

## Validation

- `api test:grading`
- `typecheck`
- `build`
- `git diff --check`
- Final code review came back clean.

## Decisions

- Kept typed essays and file uploads on one custom-question surface instead of splitting them into separate products. Less branching, fewer dead ends.
- Used extraction into the existing grading path rather than a parallel grading stack. The alternative was cleaner on paper and worse in maintenance.
- Hid the textarea while a file is selected. That is blunt, but it prevents mixed-input ambiguity and keeps submission state readable.
- Treated the privacy review as a real release blocker. Raw content and filenames leaking through git-visible artifacts was not acceptable.

## Next

- Watch for edge cases around unsupported files, extraction quality, and revision resets after repeated file replacement.
- If file grading becomes common, the contract surface will need another pass. Right now it is good enough, not elegant.

Unresolved questions:
None
