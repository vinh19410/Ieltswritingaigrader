# Plan validation (issue #35)

Mode: autonomous vibe; decisions locked by approved brainstorm issue.

| Topic | Decision | Source |
|-------|----------|--------|
| Approach | Top action bar + keep bottom CTA | Issue #35 Approach A approved |
| Sticky/floating | Out of scope | Issue risks section |
| API/share contracts | Unchanged | Issue findings |
| Visibility | `submissionId` present AND not `readOnly` | Issue acceptance |
| Trigger styles | Top `default`, bottom `outline` | Issue design |
| State sync | Shared TanStack Query key | Existing dialog |
| Form IDs | Instance-safe via `useId` | Issue risk mitigation |
| Product questions remaining | None | Issue "Unresolved questions: None" |

## Consistency sweep

- Phases cover helper → UI → i18n/validation without contradicting acceptance criteria
- Out of scope excludes sticky, API, Overall Band embedding
- Test strategy matches repo pattern: pure Node helpers in `apps/web/test`

**Result:** PASS — proceed to implement.
