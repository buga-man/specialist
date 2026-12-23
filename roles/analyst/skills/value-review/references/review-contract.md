# The portfolio review agenda contract

Path: `<product-root>/docs/product/reviews/YYYY-MM-DD-portfolio-review.md`.
Written in the team's working language; the section order is fixed. Facts only,
each with its artifact path.

```markdown
---
id: YYYY-MM-DD-portfolio-review
status: draft
last-updated: YYYY-MM-DD
---

# <Product> — portfolio review YYYY-MM-DD

## Summary
<3–5 lines: what was reviewed, what needs a decision, which artifact is stale.>

## Measurement
- Source: docs/product/measurement-calendar.md
- Reviewed: <n>; scheduled: <n>; due: <n>; overdue: <n>; no date: <n>.
- Needs action: <metric — spec — owner — status, with the spec path>

## Roadmap and initiatives
- <Initiative — issue — source: roadmap.md or initiative path>
- <Initiative in Now without a spec — initiative path>

## Decisions and assumptions
- <Decision — review date passed — decisions/YYYY-MM-DD-<topic>.md>
- <Open assumption — owner — review date — assumptions.md>

## Candidates for the next discovery
- <Candidate — evidence path — requires confirmation from owner>

## Decisions requested from the user
| # | Decision | Options | Recommended | Owner |
|---|---|---|---|---|
| 1 | <decision> | <options> | <recommended option — why> | <who decides> |
```

## Rules

- Every bullet cites the artifact path it comes from.
- The measurement counts are copied from `measurement-calendar.md`; do not
  recompute or change them.
- The agenda never invents values, progress, or owners; an unknown is
  `TBD — needs validation via <how>`.
- Items without a decision requested are listed for awareness; items with a
  decision requested appear in the final table with options and a recommendation.
- The review records decisions through `decision-record` (product mode); it does not edit the
  roadmap, specs, or value reviews itself.
