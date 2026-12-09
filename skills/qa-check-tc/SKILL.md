---
name: qa-check-tc
description: The self-check of a test case — AC coverage completeness, scenario quality, and traceability — before handing it to an independent review. Read-only. Use when the user asks "check this test case" or "is this TC ready for review". The independent review itself is qa-review-artifact.
---

# Skill: qa-check-tc

The author's self-check of a test case (TC) before handing it to review. Read-only —
it changes no files and no statuses. The next step on a pass — the independent
review, `qa-review-artifact`.

## The forks

- No parent requirement / the spec is not found → 🔴 blocker, stop the check.
- The `ac` field is empty → 🔴 blocker, coverage cannot be verified.
- The project keeps its own quality gates and they are unavailable → run only the
  structural checks (the structure step below).

## The algorithm

1. Read the TC (id, parent, ac, the scenarios), the parent spec, and the parent
   requirement (the full AC list).
2. **Traceability** — the parent is valid; `ac` matches the parent's AC — no more,
   no fewer; the coverage table is in sync with the actual sections.
3. **Completeness** — for every AC in `ac` — a positive scenario; at least one
   negative/edge.
4. **Quality** — the precondition is concrete, the steps are atomic, the result is
   observable; the edges are real boundaries, not happy-path duplicates.
5. **Structure** — no placeholders in the fields, the naming consistent with the
   project's convention, the numbering gapless.
6. Assemble the report by severity.

## The exit (into the chat, no file changes)

```
## Self-check: [TC-slug]
### 🔴 Blockers
### 🟡 Warnings
### 🔵 Suggestions
### Verdict: ✅ ready for review / ❌ needs work
```

The next step on ✅ — the independent review, `qa-review-artifact`.
