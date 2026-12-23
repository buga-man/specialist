---
name: decision-record
description: Record decisions where they outlive the conversation — technical mode writes an architecture decision as an ADR in docs/decisions/ for a hard-to-reverse trade-off; product mode writes product decisions as dated records and keeps the assumptions register.
---

# Decision record

Two modes over one question — what did we decide, and what must a fresh session
know about it:

| Mode | Trigger | Artifact |
|---|---|---|
| `technical` | a decision is hard to reverse, surprising without context, and a real trade-off | an ADR `docs/decisions/NNNN-<slug>.md` + the `README.md` index |
| `product` | a business decision is made or overturned; assumptions need one home | a dated record under `docs/product/` + the assumptions register `docs/product/assumptions.md` |

## Technical mode

Apply `references/technical.md` — the offer rule (all three or no ADR), the
format (`references/adr-format.md`), promotion and supersession, and the corpus
check `node "<skill-dir>/scripts/check-corpus.mjs"`. arch-review reads this
corpus as architecture memory.

## Product mode

Apply `references/product.md` — dated decision records (owner, status, options,
consequences, review date) and the assumptions register (owners, validation
methods, statuses); formats in `references/decision-format.md` and
`references/assumptions-format.md`; check with
`node "<skill-dir>/scripts/decision-check.mjs"`.

## Boundaries

Not for plan progress (the plan's `- Done:` markers) or `review-code` findings.
A feature spec keeps its own Decisions section; only what outlives the feature
graduates here. Readiness and portfolio reviews read both artifacts.
