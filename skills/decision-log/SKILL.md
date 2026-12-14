---
name: decision-log
description: Record product decisions and keep the assumptions register for the product — a dated product decision record per business choice with owner, status, options, consequences and review date, plus one docs/product/assumptions.md ledger for assumptions with owners, validation methods and statuses. Use when a business decision is made or overturned, when assumptions from briefs, initiatives, specs or process maps need one home, or before a readiness or portfolio review. Not for technical ADRs — adr owns those.
---

# decision-log — the memory of business decisions and assumptions

Product work accumulates choices and unknowns: why this initiative, why that
scope was dropped, which assumption the business is still betting on. Without
one home they scatter through briefs, initiatives, specs, and process maps and
get re-litigated or silently forgotten. This skill keeps two artifacts under
`docs/product/`: dated product decision records and the assumptions register.

## Input

- The choice to record or overturn — from the user, a portfolio review, a
  readiness check, an initiative, a spec, or a process map.
- Existing `docs/product/decisions/` records and `docs/product/assumptions.md`.
- Sources of assumptions: `[assumption: why]` markers and `TBD — needs
  validation via <how>` placeholders found in product artifacts and specs.

## Flow — recording a decision

1. **Check whether it is a business decision.** This skill owns product choices
   (scope, priority, pricing, audience, launch, rejecting an initiative).
   Technical decisions that outlive a feature belong to `adr` in the architect
   role — do not duplicate them here.
2. **Write one dated record** per decision:
   `<product-root>/docs/product/decisions/YYYY-MM-DD-<topic>.md`, format in
   `references/decision-format.md`. It carries the decision owner, the date, a
   review date or trigger, status (`proposed`, `accepted`, `rejected`,
   `superseded`), the decision itself, the context and problem, at least two
   options considered, and the consequences.
3. **Link the decision to the artifacts it governs** — initiative, spec,
   roadmap row, process map — by relative path from the product root.
4. **Overturning a decision** — write a new record; set the old record's status
   to `superseded` and name the new record in `Superseded by`. Never rewrite
   the history of an accepted record.
5. **Validate:**

```bash
node "<skill-dir>/scripts/decision-check.mjs" "<product-root>/docs/product"
```

## Flow — maintaining the assumptions register

1. **Keep one ledger** at `<product-root>/docs/product/assumptions.md`, format
   in `references/assumptions-format.md`: ID (`A-1`, `A-2`, ...), assumption,
   owner, how to validate, review date, status (`open`, `confirmed`,
   `refuted`), and source.
2. **Harvest assumptions** from briefs, initiatives, specs, process maps, and
   value reviews. An assumption already confirmed or refuted becomes a closed
   row with its evidence in `Source`; never delete the row.
3. **Every open assumption names an owner, a validation method, and a review
   date** — an open assumption with no way to check it is a wish. Unknowns are
   `TBD — needs validation via <how>`.
4. **Review stale rows** on the review date; close them with evidence or
   change the review date with a reason.
5. **Validate again** with the same command; the script checks both the
   decision records and the assumptions register.

## Where everything lives

- Decisions: `<product-root>/docs/product/decisions/YYYY-MM-DD-<topic>.md`.
- Assumptions: `<product-root>/docs/product/assumptions.md`.
- Product root: walk up for `.product/product.json`, else the git repository
  root, else the docs-only workspace folder from `project-brief`.

## Hard boundaries

- **No invented owners, dates, or rationales.** Unknowns are
  `TBD — needs validation via <how>`.
- **No silent history edits.** An accepted decision is superseded, not rewritten.
- **No technical ADRs.** Repositories, contracts, and architecture decisions
  stay with `adr`.
- **Decisions and assumptions are read by** `readiness-check`,
  `portfolio-review`, and `product-discovery`; hand them off by file path.

## Next

`readiness-check` checks that blocking assumptions are resolved and owned;
`portfolio-review` surfaces reviews due and open assumptions.
