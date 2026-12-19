# The value-review report contract

Path: `<product-root>/docs/product/YYYY-MM-DD-<topic>-value.md`. Written in the
team's working language; the section order is fixed.

```markdown
---
id: YYYY-MM-DD-<topic>-value
status: draft
last-updated: YYYY-MM-DD
---

# <Topic> — value review

- Spec: docs/chains/YYYY-MM-DD-<topic>/spec.md
- Delivered range: <merge-base..HEAD or release tag>
- Delivery report: <path>
- Reviewed: YYYY-MM-DD

## Summary
<One short paragraph: what shipped, which metrics were reviewed, how many
achieved / not achieved / unmeasurable.>

## Metric verdicts
| Metric | Baseline | Target | Actual | Verdict | Reason / source |
|---|---|---|---|---|---|
| <metric> | <from spec> | <from spec> | <user value or —> | achieved / not achieved / unmeasurable | <source, period, date, who; or the missing field / reason> |

Verdict vocabulary: **achieved**, **not achieved**, **unmeasurable**. The only
allowed reasons for unmeasurable: no data provided, the measurement date has
not arrived, the metric was fictitious, or a named missing contract field.

## Findings for the next discovery
- <What the hypothesis got wrong or what the spec must define better; link the
  initiative or hypothesis: docs/product/YYYY-MM-DD-<initiative>.md>
- <If a metric is unmeasurable: what to define in the spec instead — owner,
  data source, measurement window, a measurable metric>

## Sources
- <Metric> — value, period, measurement date, source, provided by <who>
```

## Contract rules

- Every metric from spec §6 has exactly one row in the verdict table.
- Every number in the report is either quoted from the approved spec or comes
  from the user's record with a named source. No derived or invented numbers.
- The **Findings for the next discovery** block is mandatory and never empty;
  each finding names what to change and links the initiative or hypothesis it
  corrects.
- The report is the relay artifact `value-review → product-discovery`.
