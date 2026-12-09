---
name: qa-review-tc
description: The test-case review in two phases — the author's read-only self-check, then an independent review from a fresh context (a new session or a subagent). Finds coverage misses against the parent AC, scenario-quality gaps, traceability desyncs, and contradictions with adjacent specs. Use when the user asks to check or review a test case ("check this TC", "review this TC"); specs belong to spec-review, product code to code-review, test code to qa-test-reviewer.
---

# Test-case review

Two phases, both read-only — no file changes, no status changes. Phase 1 is the
author's own check before handing the case on; phase 2 is the independent review.
The next step on a phase-1 ✅ is phase 2.

## The forks

- No parent requirement / the spec is not found → 🔴 blocker, stop.
- The `ac` field is empty → 🔴 blocker, coverage cannot be verified.
- The project keeps its own quality gates and they are unavailable → run only the
  structural checks.
- The artifact is not a test case (a business requirement, a spec, a decision
  record, product code) — outside this skill; the owning role reviews it
  (spec-review, code-review, arch-review). Test **code** is `qa-test-reviewer`.

## Phase 1 — the author's self-check

1. Read the TC (id, parent, ac, the scenarios), the parent spec, and the parent
   requirement (the full AC list).
2. **Traceability** — the `parent`/`ac` fields and the two-way coverage follow
   `sh-traceability` (the model is not restated here): the parent is valid, `ac`
   matches the parent's AC — no more, no fewer, the coverage table is in sync
   with the actual sections.
3. **Completeness** — for every AC in `ac` — a positive scenario; at least one
   negative/edge.
4. **Quality** — the precondition is concrete, the steps are atomic, the result
   is observable; the edges are real boundaries, not happy-path duplicates.
5. **Structure** — no placeholders in the fields, the naming consistent with the
   project's convention, the numbering gapless.
6. Assemble the report by severity — into the chat.

```
## Self-check: [TC-slug]
### 🔴 Blockers
### 🟡 Warnings
### 🔵 Suggestions
### Verdict: ✅ ready for review / ❌ needs work
```

## Phase 2 — the independent review

Never reuse the same dialogue context for creating and reviewing: a fresh
session or a subagent takes the reviewer seat. The goal — find the mismatches,
the gaps, and the contradictions before the test case moves to its next status.

1. Read the TC + the related spec + the parent requirement. Confirm the artifact
   and its type before starting.
2. **Structure** — the fields are filled, the mandatory sections are present.
3. **Coverage** — every AC has a positive scenario plus at least one
   negative/edge; coverage misses are always 🔴 blockers.
4. **Scenario quality** — concrete preconditions, atomic steps, observable
   results, real boundaries.
5. **Traceability** — `parent`/`children` point at existing artifacts, both ways.
6. **Contradictions** — cross-check against the adjacent specs and recorded
   decisions; flag conflicts.
7. Assemble the report by severity — into the chat; the user decides whether the
   findings go to the creating role or the case is accepted as is.

```
## Reviewer report: [TC-slug]
### 🔴 Blockers (fix before the next status)
### 🟡 Warnings
### 🔵 Suggestions
### Verdict: ✅ ready for the next step / ❌ needs work
```

The reviewer saves no files and changes no statuses — the creating role does
that after receiving the report.
