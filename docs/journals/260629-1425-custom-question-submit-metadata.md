# Custom Question Submit Metadata

## Context

Custom question setup could pass task/type/prompt/image into `/submit/custom`, but submit toolbar did not show the configured task/type. Back navigation also dropped users on the default questions tab.

## What Happened

- Added read-only task/type badges for preselected custom questions in `EssaySubmission`.
- Kept regular preselected questions unchanged and preserved no-preselected task/type selects.
- Routed fullscreen Back from `/submit/custom` to `/questions?tab=custom`.
- Accepted `tab=custom` in the questions route search parser.
- Redirected direct empty `/submit/custom` visits to the custom tab and disabled quota fetch until custom question state exists.
- Prevented custom submissions from persisting sentinel `questionId: "custom"`.

## Validation

- `pnpm --filter @writebuddy/web typecheck`
- `pnpm run typecheck`
- `pnpm run check`
- Tester, UI, and code-review subagents completed; final code review score 98/100.

## Decisions

- Use existing `Badge` and contract label helpers for compact, non-interactive metadata.
- Keep custom submission payload semantics clean by omitting `questionId` for custom prompts.

## Next

- Add browser route coverage later if the repo gains a web test harness.
