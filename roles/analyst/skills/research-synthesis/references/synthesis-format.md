# The research synthesis format

Path: `<product-root>/docs/product/research/YYYY-MM-DD-<topic>.md`. Written in
the team's working language; the section order and evidence IDs are fixed.

```markdown
---
id: YYYY-MM-DD-<topic>
status: draft
last-updated: YYYY-MM-DD
---

# <Topic> — research synthesis

- Method: <interviews / survey / support tickets / mixed>
- Sample: <who and how many; unknown is TBD — needs validation via <how>>
- Period: <YYYY-MM-DD..YYYY-MM-DD>
- Sources: <files, links, or interview IDs — data only>

## Summary (BLUF)
<3–5 sentences: what the research covered and the strongest evidence-backed takeaway.>

## Evidence table
| ID | Quote | Source | Date | Observation | Interpretation / hypothesis | Confidence |
|---|---|---|---|---|---|---|
| E1 | "The address form asks for the same address twice." | interview #3, warehouse manager | 2026-12-01 | The participant described entering the delivery address twice. | The duplicate field is a drop-off cause [assumption: reported twice] | high |
| E2 | "I always call support to check the order." | ticket #4821 | 2026-12-03 | The customer called support for order status. | Status is not visible in the portal | medium |

## Findings
- F1: The duplicate address field appears in every interview; see E1, E2.

## Opportunities for product-discovery
- Shorten the address step; evidence E1. [assumption: drop-off data will confirm]

## Open questions
| # | Question | Next validation |
|---|---|---|
| 1 | Is the drop-off the same on mobile? | Review mobile analytics with the owner |
```

## Rules

- **Quote is verbatim** — wrapped in quotation marks, copied from the source;
  never paraphrased, never invented. `Source` names where it came from and
  `Date` is when it was collected.
- **Observation is a fact; Interpretation is a hypothesis.** Mark inference
  with `[assumption: why]`.
- **Confidence vocabulary:** `high`, `medium`, `low`.
- **Every finding and opportunity references existing evidence IDs** (`E1`,
  `E3`); an opportunity with no evidence carries `[assumption: why]`.
- **No invented numbers** — a sample size, a frequency, or a percentage comes
  from the sources or is absent; unknowns are `TBD — needs validation via
  <how>`.
- **Not a spec:** no acceptance criteria, `Verify:`, API, or architecture.

## Mechanical check

```bash
node "<skill-dir>/scripts/research-check.mjs" "<synthesis.md>"
```

Exit 0 on a clean synthesis; exit 1 lists missing fields or sections, empty
table cells, an unknown confidence value, findings or opportunities that
reference a missing evidence ID, or a bare `TBD`.
