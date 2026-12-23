# The business case format

Inputs file: `<product-root>/docs/product/business-cases/YYYY-MM-DD-<topic>.inputs.json`
Output: `<product-root>/docs/product/business-cases/YYYY-MM-DD-<topic>-business-case.md`

## Inputs JSON

```json
{
  "title": "Shorten checkout",
  "currency": "USD",
  "periodUnit": "year",
  "discountRate": 0.1,
  "discountRateSource": "finance policy memo 2026-11",
  "benefits": [150, 150, 150],
  "benefitsSource": "Growth model 2026-12",
  "costs": [200, 100, 100],
  "costsSource": "Delivery estimate 2026-12",
  "date": "2026-12-14"
}
```

## Rules

- title, currency, benefitsSource, costsSource, discountRateSource are
  non-empty strings.
- periodUnit is one of `year`, `quarter`, `month`.
- discountRate is a finite number in [0, 1) — `0.1` means 10%.
- benefits and costs are non-empty arrays of finite numbers >= 0 with the
  same length; index i is period i+1.
- date is optional and, when present, is YYYY-MM-DD; it feeds the frontmatter
  id and last-updated.
- Invalid inputs exit 1 with every finding and write nothing.

## Calculations

- Net per period: `benefits[i] - costs[i]`.
- Payback: 1 period when cumulative net is already non-negative after the
  first period; otherwise the crossing period with linear interpolation,
  `(k - 1) + (-cumulative after k-1) / net of period k`. A series that never
  turns non-negative is reported as not recovered inside the horizon.
- NPV: sum over periods i=1..n of `net[i] / (1 + discountRate)^i`
  (end-of-period discounting).
- ROI: `(sum(benefits) - sum(costs)) / sum(costs) * 100%`, or `n/a (no costs)`
  when total costs are zero.
- Sensitivity: benefits and costs each scaled by 0.8 and 1.2 independently,
  plus combined Downside (benefits -20%, costs +20%) and Upside (benefits
  +20%, costs -20%).

## Output skeleton

```markdown
---
id: YYYY-MM-DD-<topic>-business-case
status: draft
last-updated: YYYY-MM-DD
---

# <title> — business case

- Currency: <code>
- Period unit: year (<n> periods)
- Discount rate: 10% (source: <source>)
- Benefits source: <source>
- Costs source: <source>

## Inputs
| Period | Benefits | Costs | Net |
|---|---|---|---|
| 1 | 150.00 | 200.00 | -50.00 |
| **Total** | **450.00** | **400.00** | **50.00** |

## Results
- Payback: 2.00 years
- NPV: 33.43 USD (end-of-period discounting at 10%)
- ROI: 12.5% (total benefits 450.00 vs total costs 400.00)

## Sensitivity (±20%)
| Scenario | Payback | NPV | ROI |
|---|---|---|---|

## Assumptions and limits
- <note>
```

## Mechanical check

```bash
node "<skill-dir>/scripts/business-case.mjs" "<inputs.json>" [--out "<case.md>"]
```

Exit 0 — written to `--out` or printed to stdout; exit 1 — findings (missing
or invalid input); exit 2 — usage, unreadable input, or invalid JSON.
