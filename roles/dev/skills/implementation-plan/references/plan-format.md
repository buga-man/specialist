# The implementation-plan format

The template implementation-plan writes, verbatim as its SKILL.md carried it. Read at
write time; the machine-readable markers the spec-gate hook parses stay documented in
the SKILL.md's Rules.

```markdown
---
id: <topic>-<repo>         # unique artifact id — follow the sibling docs' convention
parent: <repo-spec-id>
children: []               # downstream artifacts (reviews…) — appended as created
status: draft              # draft / approved
last-updated: YYYY-MM-DD
---

# <Topic> — implementation plan (<repo-name>)

- Date: YYYY-MM-DD
- Status: draft / approved
- Specs: business <link> · system <link> · repo <link>
- Repository: <name>
- Branch: <feat/<topic>-<repo>> — created before Task 1, one branch (or worktree) for
  the whole plan; spec-review diffs it against the base
- Execution: one task = one commit, in order; each task is executable
  by a fresh agent holding the repo spec and this task alone.
- Ambiguity: on an ambiguity the specs do not cover — halt and ask (the default),
  or skip and report. Silence is not an option.

## Constraints
Verbatim from the specs — only what shapes the code: versions, conventions,
API behavior, security rules.

## Review focus   (optional — carried from the system spec)
Failure modes the specs imply but no task tests — for qa and arch-review;
a plan that drops the spec's review focus says so here in writing.

## Tasks

### Task 1: <outcome in one line>
- Source: [repo spec §N]
- Files: `src/api/export.ts`, `src/api/export.test.ts`
- Do:
  1. <single action>
  2. <single action>
- Interfaces: consumes <…> · produces <…>   (only when coupled to another task)
- Risk: <what makes this task risky>   (optional)
- Revert: <the one-line undo>   (optional)
- Criteria: <business criteria this task serves>   (optional)
- Verify: <exact command> → <expected result>
- Verify (red): <exact command> → <the failure before the feature exists>   (optional, tests-first)
- Commit: <message>
<!-- Do not write a "- Done:" line here: the executor adds it when the task closes,
     and any Done marker already present makes the spec-gate treat the task as closed. -->

### Task 2: ...

## Decision log   (optional — mid-execution decisions, dated, with rationale)
- YYYY-MM-DD: <decision> — <rationale>
<!-- These lines are the ruling candidates the architect role grades into the
     decision corpus (`decision-record`, technical mode): decision — why — what it costs if wrong. -->

## Revert   (optional — plans of more than one task or any risky task)
Undos in reverse execution order, then one post-rollback verify:
- Task 2: <undo> · Task 1: <undo>
- After rollback: <verify command → expected>
```
