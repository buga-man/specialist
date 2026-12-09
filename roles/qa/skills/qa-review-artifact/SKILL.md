---
name: qa-review-artifact
description: An independent review of a test case with a fresh context — separate from whoever created it. Catches mismatches, gaps, and contradictions before the TC moves on. Use when the user asks "review this test case" or "check this TC as a reviewer". The author's own self-check is qa-check-tc.
---

# Workflow: review-artifact

**The role**: the reviewer — a separate pass from the role that created the artifact.
Never reuse the same dialogue context for creating and reviewing: a fresh session or
a subagent takes the reviewer seat.

**The goal**: find the mismatches, the gaps, and the contradictions before the test
case moves to its next status.

## The input

The path/ID of the test case. If the artifact type is not a test case (a business
requirement, a spec, a decision record, product code) — it is outside the QA
checklist set; say so and do not run this skill — the owning role reviews its own
artifact types (spec-review for specs, code-review for code, arch-review for
architecture decisions).

## The algorithm (a test case)

1. Read the TC + the related spec + the parent requirement.
2. **Structure**: the fields are filled, the naming follows the project's
   convention, the mandatory sections are present.
3. **Coverage**: `ac` matches the parent's AC; every AC has a positive scenario plus
   at least one negative/edge; the coverage table is in sync with the content.
4. **Scenario quality**: concrete preconditions, atomic steps, observable results,
   real boundaries.
5. **Traceability**: `parent`/`children` point at existing artifacts.
6. **Contradictions**: cross-check against the adjacent specs and recorded decisions
   — flag conflicts.
7. Assemble the report by severity — coverage misses (the step above) are always 🔴
   blockers.

## The control points

Before starting — confirm the artifact and its type. After — the report goes to the
chat; the user decides whether to hand the findings to the creating role or accept
without fixes.

## The exit

```
## Reviewer report: [TC-slug]
### 🔴 Blockers (fix before the next status)
### 🟡 Warnings
### 🔵 Suggestions
### Verdict: ✅ ready for the next step / ❌ needs work
```

The reviewer saves no files and changes no statuses — the creating role does that
after receiving the report.
