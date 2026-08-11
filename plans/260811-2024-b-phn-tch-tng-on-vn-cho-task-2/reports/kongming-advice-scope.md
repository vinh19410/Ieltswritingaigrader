# Kongming advice — scope design

Date: 2026-08-11  
Checkpoint: after codebase analysis, before plan write  
Status: GO

## Verdict

**GO 3-layer (prompt + API strip + UI hide).** Not UI-only. Historical Task 2: keep Mongo field, hide UI; strip only new write-path. Prefer one logical ship unit. Model quality risk low / net-positive for logicAnalysis + sentenceCorrections budget.

## Locked choices

1. Approach A+B+C (not UI-only, not prompt+UI without strip)
2. No Mongo migration / no schema delete
3. No strip-on-read required for v1
4. UI gate: `question?.task !== 'task2'`
5. Do not reject Task 2 for emitting PF — strip instead
6. Do not lower GRADING_MAX_COMPLETION_TOKENS in same PR

## Risks called out

1. Shared PF prompt block must be fully task-gated (not only remove TASK_2_PARAGRAPH_FEEDBACK_RULE)
2. UI fail-open when question null is intentional
3. Invert tests that currently assert Task 2 prompt includes PF
4. Shared mapper may still forward historical PF — OK with UI gate

## Source

Session spawn `kongming` under `/ak:plan --advice`.
