# The product glossary format

Path: `<product-root>/docs/product/glossary.md`. Written in the team's working
language; the column set is fixed for the mechanical check.

```markdown
---
id: glossary
status: draft
last-updated: YYYY-MM-DD
---

# Product glossary

| Term | Definition | Synonyms / avoid | Owner |
|---|---|---|---|
| Checkout | The step where a customer confirms an order and pays for it. | basket (avoid); order form | A. Petrova, PM |
| Order | A confirmed request to buy one or more items. | purchase (avoid); request | Warehouse lead |
```

## Rules

- **Definition stands alone** — a reader outside the project can use it without
  reading other terms; do not define a term using itself.
- **One row per term** — terms and synonyms are unique across the table; a term
  or synonym that appears in two rows is a conflict.
- **Synonyms / avoid** — split entries with `;`. Mark rejected synonyms with
  `(avoid)` or `avoid:`; the script normalizes both. Write `—` when there are
  none.
- **Owner** — a person or role responsible for the definition; unknown is
  `TBD — needs validation via <how>`.
- **Every `TBD` carries its validation path** — never a bare placeholder.
- **Changes are visible** — when a definition changes, append a dated line to a
  `## Change log` section if the team keeps one; never silently redefine a term
  used by approved specs without reporting the conflict.

## Mechanical check

```bash
node "<skill-dir>/scripts/glossary-check.mjs" "<glossary.md>"
```

Exit 0 on a clean glossary; exit 1 lists the findings — missing requirements
table, missing column, empty cell, bare `TBD`, duplicate term or synonym
across rows.
