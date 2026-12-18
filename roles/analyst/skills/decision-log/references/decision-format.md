# The product decision record format

Path: `<product-root>/docs/product/decisions/YYYY-MM-DD-<topic>.md`. Written in
the team's working language; the fields and status vocabulary are fixed.

```markdown
---
id: YYYY-MM-DD-<topic>
status: proposed
last-updated: YYYY-MM-DD
---

# <Decision title> — product decision

- Decision owner: <name or role>
- Date: YYYY-MM-DD
- Review date: YYYY-MM-DD or whenever <trigger>
- Superseded by: decisions/YYYY-MM-DD-<other>.md

## Decision
We will <the choice, one paragraph>.

## Context and problem
<What made the choice necessary; link the initiative, spec, or review.>

## Options considered
| Option | Why chosen or why not |
|---|---|
| <option 1> | <reason> |
| Do nothing | <consequence> |

## Consequences
<What becomes easier, harder, or decided later.>

## Links
- Initiative: YYYY-MM-DD-<initiative>.md
- Spec: docs/chains/YYYY-MM-DD-<topic>/spec.md
```

## Rules

- **Status vocabulary:** `proposed`, `accepted`, `rejected`, `superseded`.
  The frontmatter carries the status; one decision, one record.
- **Required fields:** `Decision owner` and `Date` (YYYY-MM-DD). A
  `proposed` or `accepted` decision also carries a `Review date` (a date or
  `whenever <trigger>`).
- **Required sections, non-empty:** Decision, Context and problem, Options
  considered, Consequences. Options considered names at least two options
  (bullets or table rows), usually including do nothing.
- **Superseding:** a `superseded` record carries `Superseded by:` pointing to
  the newer decision file; the newer record explains the change in Context.
- **Every `TBD` carries its validation path** — `TBD — needs validation via
  <how>` — never a bare placeholder.

## Mechanical check

```bash
node "<skill-dir>/scripts/decision-check.mjs" "<product-root>/docs/product"
```

Exit 0 on a clean log; exit 1 lists every finding — missing frontmatter or
fields, an unknown status, a missing section, fewer than two options, a
superseded link that does not exist, a bare `TBD`.
