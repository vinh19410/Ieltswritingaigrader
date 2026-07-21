---
phase: 5
title: "Update documentation and handoff"
status: completed
priority: P2
effort: "2h"
dependencies: [3]
---

# Phase 5: Update documentation and handoff

## Context Links

- [Plan overview](./plan.md)
- [README](../../README.md)
- [System architecture](../../docs/system-architecture.md)
- [Project roadmap](../../docs/project-roadmap.md)
- [Codebase summary](../../docs/codebase-summary.md)

## Overview

Document the importer as internal/admin CLI tooling. Keep docs honest: this adds a backend import pipeline, not UI integration, live grading, user accounts, or a crawler.

## Key Insights

- Existing docs repeatedly state there is no persistence. After implementation, that must become "MongoDB exists for importer/question-bank draft data only."
- Docs must not imply imported content is public or rights-cleared.
- Roadmap should mark importer progress without claiming product integration.

## Requirements

- Functional: update setup/run docs with env vars and command examples.
- Functional: update architecture to include importer data flow and MongoDB Atlas boundary.
- Functional: update roadmap/changelog-equivalent docs after implementation.
- Non-functional: concise docs; no secret examples beyond placeholders.

## Architecture

```text
local user export -> API CLI importer -> MongoDB Atlas writing_questions

web app remains:
static WRITING_QUESTIONS -> local writing flow
```

## Related Code Files

| Action | File | Notes |
| --- | --- | --- |
| Modify | `README.md` | Add importer setup/command; keep prototype limits accurate. |
| Modify | `docs/system-architecture.md` | Add internal importer and Atlas boundary. |
| Modify | `docs/codebase-summary.md` | Add importer files and commands after implementation. |
| Modify | `docs/project-roadmap.md` | Mark importer milestone/status. |
| Optional modify | `docs/deployment-guide.md` | Note Atlas secret handling if deploy docs mention env. |

## File Inventory

| File | Action | Rough Size | Test Impact |
| --- | --- | ---: | --- |
| `README.md` | Modify | small | Command accuracy review. |
| `docs/system-architecture.md` | Modify | medium | Architecture consistency review. |
| `docs/codebase-summary.md` | Modify | medium | File list accuracy. |
| `docs/project-roadmap.md` | Modify | small | Roadmap status. |
| `docs/deployment-guide.md` | Optional modify | small | Secret handling. |

## Interface Checklist

- [x] Docs show `pnpm --filter @ielts-writing-ai-grader/api import:writing-questions -- --input <file>` dry-run.
- [x] Docs show `--apply` as the only write mode.
- [x] Docs list `MONGODB_URI` and `MONGODB_DB_NAME` placeholders.
- [x] Docs state imported rows are draft-only.
- [x] Docs state no live crawl/no Cloudflare bypass.

## Dependency Map

- Depends on Phase 3 for final command/env/index names.
- Can run alongside Phase 4 if verification files do not change doc command names.

## Implementation Steps

1. Read final importer command names and env keys from code.
2. Update README install/run/check sections with importer commands.
3. Update architecture with importer-only Atlas data flow.
4. Update codebase summary with new API importer modules.
5. Update roadmap status and next steps.
6. Add rollback note: remove script/dependency and drop dev collection/indexes if needed.
7. Verify docs do not claim UI integration or rights clearance.

## Success Criteria

- [x] Docs match implemented command and env names.
- [x] Docs preserve prototype limits for web/API grading.
- [x] Docs state secrets are local and `.env` must not be committed.
- [x] Docs state sample answers remain internal/draft until rights confirmed.
- [x] No unresolved implementation questions remain.

## Test Scenario Matrix

| Priority | Scenario | Expected |
| --- | --- | --- |
| Critical | New dev reads README | Can run dry-run without guessing script name. |
| Critical | Security review reads docs | Sees no crawler, no secret commit, draft-only guardrail. |
| High | Architecture review | Understands importer does not power UI yet. |
| Medium | Rollback needed | Docs explain code and DB cleanup path. |

## Todo List

- [x] Update README.
- [x] Update system architecture.
- [x] Update codebase summary.
- [x] Update roadmap.
- [x] Review docs for overstated product claims.

## Risk Assessment

- Risk: docs overclaim live question-bank functionality. Mitigation: explicit internal/admin-only wording.
- Risk: env examples leak credential shape too concretely. Mitigation: placeholders only.
- Risk: roadmap implies rights cleared. Mitigation: rights confirmation stays future task.

## Security Considerations

- Document least-privilege Atlas user.
- Document redacted logs and sanitized summary reporting.
- Document local/manual input only.

## Next Steps

- After docs and tests pass, run a user-provided export through dry-run before any apply.
