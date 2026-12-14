# The opportunity-scan report contract

Path: `<product-root>/docs/product/YYYY-MM-DD-opportunity-scan.md`. Written in
the team's working language; every candidate is a hypothesis with evidence and
the marker **requires confirmation from owner** (or its exact equivalent in the
working language, e.g. "требует подтверждения у владельца"). No invented
business numbers.

```markdown
---
id: YYYY-MM-DD-opportunity-scan
status: draft
last-updated: YYYY-MM-DD
---

# Opportunity scan — YYYY-MM-DD

## Summary
<One paragraph: what was scanned and how many candidates were found.
If the scan was refused, say so here and list zero candidates.>

## Scan scope
- Mode: federated product search (<N> members) / single repository, no federated search
- Searched: <what was searched — indexes, codemap, repositories, documents>
- Excluded / not visible: <what the scan could not see>

## Candidates
| ID | Category | Hypothesis | Evidence | Marker |
|---|---|---|---|---|
| OPP-1 | duplicated functionality | Possible duplicate of <capability> in <member A> and <member B> | [code: alpha/src/pricing.py:1], [code: beta/src/pricing.py:1] | requires confirmation from owner |
| OPP-2 | manual operation | <hypothesis> | [code: path:line] | requires confirmation from owner |
| OPP-3 | inconsistent contracts | <hypothesis> | [spec: docs/... §N], [code: path:line] | requires confirmation from owner |
| OPP-4 | abandoned feature | <hypothesis> | [code: path:line] | requires confirmation from owner |
| OPP-5 | documentation vs code | <hypothesis> | [docs: path], [code: path:line] | requires confirmation from owner |

## Handoff to product-discovery
Candidates above are inputs for `product-discovery` — each needs an owner
confirmation of the business pain before it becomes an initiative. Never
ready tasks.
```

## Refusal form

When no product manifest, no repository, and no indexes exist, write the honest
refusal instead of a candidate table: the Summary states the refusal and what is
missing, the Scan scope says `Mode: refusal`, and Candidates is empty.

## Candidate rules

- Each evidence citation is `[code: path:line]` or `[docs: path]` and was
  opened and verified.
- Each hypothesis is phrased as a possibility ("possible", "may"), never as a
  proven conclusion.
- Each row carries `requires confirmation from owner`.
- No business numbers: no cost, time saved, revenue, or percentage.
- No priority score and no acceptance criteria — this is not an initiative yet.
