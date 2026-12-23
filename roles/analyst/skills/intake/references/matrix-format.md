# The requirements matrix format

Path: `<product-root>/docs/product/requirements/YYYY-MM-DD-<source>.md`.
Written in the team's working language; the column set and status vocabulary
are fixed so the matrix can be checked mechanically.

```markdown
---
id: YYYY-MM-DD-<source>
status: draft
last-updated: YYYY-MM-DD
---

# <Source document> — requirements matrix

- Source: <document name, version, link or file>
- Received: YYYY-MM-DD
- Owner on our side: <name or role>
- Scope: <what part of the source this matrix covers>

## Requirements
| ID | Source quote | Interpretation | Priority | Status | Handled by | Reason / next step |
|---|---|---|---|---|---|---|
| R-1 | "<verbatim quote>" [source §1.2, p. 4] | <our reading in team language> | must | in-scope | docs/chains/YYYY-MM-DD-<topic>/spec.md | — |
| R-2 | "<verbatim quote>" [source §2] | <our reading> | should | out-of-scope | — | <why it is out of scope> |
| R-3 | "<verbatim quote>" [source §3] | <our reading> | must | needs-clarification | — | <owner / what must be clarified> |
| R-4 | "<verbatim quote>" [source §4] | same as R-1 | could | duplicate | R-1 | — |

## Summary
- Counts by status: in-scope <n>, out-of-scope <n>, needs-clarification <n>, duplicate <n>.
- In-scope requirements without an owning initiative or spec: <IDs or none>.

## Questions for the business
| # | Question | Owner | Needed by |
|---|---|---|---|
| 1 | <question> | <name or role> | <date or TBD — needs validation via <how>> |
```

## Status and priority vocabulary

- **Priority:** `must`, `should`, `could`.
- **Status:** `in-scope`, `out-of-scope`, `needs-clarification`, `duplicate`.

## Rules

- **Quote verbatim.** The `Source quote` cell is copied from the document,
  with the section or page in brackets. The `Interpretation` cell is our
  reading — never merged into the quote.
- **One requirement per row.** Compound requirements are split; IDs are stable
  and never reused.
- **Reason and next step are mandatory where the status demands one:**
  `out-of-scope` carries the reason; `needs-clarification` carries the owner
  and the question; `duplicate` names the original ID.
- **In-scope links:** `Handled by` carries the path to an initiative or spec
  relative to the product root, or `TBD — needs validation via <how>`.
- **Every `TBD` carries its validation path** — `TBD — needs validation via
  <how>` — never a bare placeholder.
- **The matrix is not a spec:** no acceptance criteria, no `Verify:`, no API,
  no architecture.

## Mechanical check

```bash
node "<skill-dir>/scripts/requirements-check.mjs" "<matrix.md>" --root "<product-root>"
```

Exit 0 on a clean matrix; exit 1 lists every violation — a missing column, an
empty quote or interpretation, an unknown priority or status, a missing reason
or next step, a duplicate that does not resolve to an existing ID, an in-scope
row without a handler, a handler path that does not exist, or a bare `TBD`.
