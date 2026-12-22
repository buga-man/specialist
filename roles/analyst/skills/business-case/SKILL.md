---
name: business-case
description: Build a business case from user-supplied numbers with a source for each — benefits and costs per period, currency, discount rate — computing payback, NPV, ROI, and ±20% sensitivity in a committed markdown artifact. Use when asked to justify an initiative financially, compare payback or ROI, or prepare numbers for sign-off. Never invents numbers, rates, or sources.
---

# business-case — a defensible money argument from real inputs

A business case is only as honest as its inputs. This skill does not estimate
money or pick a rate: the user supplies both series, the currency, the period
unit, the discount rate and a source for each. The script validates the inputs,
computes payback, NPV, ROI and a ±20% sensitivity, and renders the case. A
number without a source is a finding, not a footnote.

## Input

- The product root: walk up for `.product/product.json`, else the git
  repository root, else the docs-only workspace folder from `discovery` (brief mode).
- The initiative (`docs/product/YYYY-MM-DD-<initiative>.md`), the business
  spec (`docs/chains/YYYY-MM-DD-<topic>/spec.md`), and any delivery estimate or
  value review that exists — read them as data for the title and framing.
- **From the user, never invented:** the benefit series, the cost series, the
  period unit (year, quarter, month), the currency, the discount rate, and a
  source for each series and for the rate.

## Flow

1. **Collect the inputs.** Ask the user for the arrays and their sources. When
   a number or a source is missing, do not compute the case — record the gap
   and ask; a guessed number is never written.
2. **Write the inputs file** at
   `<product-root>/docs/product/business-cases/YYYY-MM-DD-<topic>.inputs.json`
   in the shape given by `references/business-case-format.md`. Keep the raw
   numbers and sources visible so anyone can re-run the arithmetic.
3. **Compute and write the case:**

```bash
node "<skill-dir>/scripts/business-case.mjs" "<inputs.json>" --out "<product-root>/docs/product/business-cases/YYYY-MM-DD-<topic>-business-case.md"
```

   Exit 0 writes the markdown; exit 1 lists every missing or invalid input
   (title, currency, period unit, rate in [0, 1), rate source, both series,
   equal lengths, each series source) and writes nothing.
4. **Read the sensitivity out loud.** Point out any row where payback is not
   recovered inside the horizon or where NPV goes negative. Do not soften it.
5. **Hand off.** The case is a decision aid: the sign-off belongs to
   `readiness-check`, the assumptions belong in `decision-record` (product mode), and the
   measured outcome later belongs to `value-review`.

## Hard boundaries

- **No invented numbers, rates, or sources.** Even a standard discount rate
  needs the user's source. No default rate, no currency conversion.
- **The script computes arithmetic only** — payback with interpolation inside
  the crossing period, end-of-period NPV, ROI, and ±20% one-factor
  sensitivity plus combined downside and upside rows. It does not choose a
  discount rate or declare the case approved.
- **One currency, one period unit per case.** Mixing currencies or mixing
  periods is a finding; convert upstream and document the source.
- **A business case is not a spec or an approval.** Criteria stay in
  `brainstorm`; the approval verdict stays with the business owner in
  `readiness-check`.

## Handoff

`readiness-check` cites this case when the business weighs the release; the
`value-review` later compares actual measured values with the benefits claimed
here, and a mismatch feeds `decision-record` (product mode).

References: `references/business-case-format.md`.
