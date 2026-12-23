# The assumptions register format

Path: `<product-root>/docs/product/assumptions.md`. Written in the team's
working language; the column set and status vocabulary are fixed.

```markdown
# Assumptions register

- Updated: YYYY-MM-DD

| ID | Assumption | Owner | How to validate | Review date | Status | Source |
|---|---|---|---|---|---|---|
| A-1 | Customers abandon checkout because the address form has too many fields. | A. Petrova, PM | Five customer interviews; analytics drop-off per field | 2027-01-15 | open | docs/product/2026-12-14-shorten-checkout.md |
| A-2 | The warehouse can confirm an order within one hour. | Warehouse lead | Review the last month of order timestamps | 2026-12-20 | confirmed | warehouse export, 2026-12-10, provided by Warehouse lead |
```

## Rules

- **ID:** `A-1`, `A-2`, ... — stable and never reused. Statuses: `open`,
  `confirmed`, `refuted`.
- **One assumption per row**, phrased so the outcome can confirm or refute it.
- **Open rows must name** an owner, a concrete `How to validate`, and a
  `Review date`; a row without a way to check it is not allowed to stay open.
- **Every row carries a `Source`** — the artifact where the assumption lives,
  an answer (`[answer #N]`), or a piece of evidence that closed it.
- **Closed rows stay** with their evidence; never delete a confirmed or
  refuted row.
- **Every `TBD` carries its validation path** — `TBD — needs validation via
  <how>` — never a bare placeholder.

## Mechanical check

```bash
node "<skill-dir>/scripts/decision-check.mjs" "<product-root>/docs/product"
```

The script checks `assumptions.md` when present — required columns, unique IDs,
known statuses, owners, open-row validation method and review date, sources,
and bare `TBD`.
