# The sanity report — format

The skeleton of `docs/kb/YYYY-MM-DD-corpus-sanity.md`, with one worked
example. The blocks, the caps and the re-verification duty follow the
repository's report contract — `sh-contracts`'s `references/report-contract.md`; this
page keeps only what is the sweep's own. The report runs the core:
`Report core: Summary / Findings / Verdict / Next actions.` — the sweep keeps
no severity scale, so its `## Verdict` states the terminal fact instead.

## Frontmatter

```yaml
---
id: KB-SANITY-<NNN>        # the report is itself a corpus document
title: Corpus sanity
status: draft
---
```

## Body — the report core, in order

1. **`## Summary`** — the BLUF (what corpus was swept, how the sweep came
   out) and the summary table — class × count × route, one row per finding
   class.

   | class | count | route |
   |---|---|---|
   | contradiction | 1 | fix |
   | stale draft | 2 | fix |
   | noise candidate | 3 | delete — owner decides |

2. **`## Findings`** — every finding carries a verbatim quote of at most two
   lines from each of its two documents, anchored `file:§heading`. When the
   sweep re-verifies a previous report, the `Re-verified:` line opens the
   section:

   > **C-001 The receiving dock capacity disagrees** — the process view says
   > 40, the plan says 60.
   > `warehouse/CONTRA-A.md` §Receiving: "The receiving dock handles 40
   > pallets per shift."
   > `warehouse/CONTRA-B.md` §Receiving: "The receiving dock handles 60
   > pallets per shift."

3. **`## Verdict`** — the sweep names no scale: the section states the
   sweep's terminal fact — the counts by route (what is proposed for fixing,
   what for an edge, what for the owner's delete decision) and the
   chain-health statement ("no in-force record rests on a draft" is a claim
   the report owns).

4. **Impact zone — the routing table** — finding → route (`fix` / `edge` /
   `delete` / `wontfix`) → the proposed act. The owner decides; the sweep
   never edits or deletes a corpus document itself.

5. **`## Next actions`** — what the user owes: the fix, edge and delete
   decisions are the owner's, never the sweep's. Empty is written
   `Next actions: none`, never omitted.

6. **`## Set aside`** — smells without both quotes, with the reason each was
   set aside.

7. **The lines the report contract owns** — the overflow line past the cap,
   the `Re-verified:` line over the previous report's findings (closed / not
   closed / fixed with regression), and the final `Recurring:` line of
   finding classes. When `freshness.source` was `none`, the report says so
   and carries no freshness findings.

The source-kind rule reads for documents as: a finding inside a template or
example document is a note at most — the corpus's own samples are not its
truth.

## The worked example, condensed

```markdown
---
id: KB-SANITY-007
title: Corpus sanity
status: draft
---

# Corpus sanity — 2026-12-08

## Summary

Swept 214 documents; 6 findings in 3 classes. The only chain-health risk is
C-001; no in-force record rests on a draft once the proposed edges land.

| class | count | route |
|---|---|---|
| contradiction | 1 | fix |
| stale draft | 2 | fix |
| noise candidate | 3 | delete — owner decides |

## Findings

Re-verified: KB-SANITY-006 — 2 closed, 0 not closed, 0 fixed with regression.

### C-001 The receiving dock capacity disagrees

The process view says 40, the plan says 60.
`warehouse/CONTRA-A.md` §Receiving: "The receiving dock handles 40 pallets
per shift."
`warehouse/CONTRA-B.md` §Receiving: "The receiving dock handles 60 pallets
per shift."

## Verdict

1 contradiction to fix, 2 stale drafts to fix, 3 delete candidates for the
owner, 1 dead link for an edge. Nothing in force rests on a draft.

## Routing

| finding | route | proposed act |
|---|---|---|
| C-001 | fix | reconcile the two numbers in the planning view |
| N-001..N-003 | delete | three unreferenced superseded notes — the owner disposes |

## Next actions

- The owner rules on N-001..N-003 — delete or keep as archive by design.
- The planning view's owner reconciles C-001's two capacity numbers.

## Set aside

- naming drift in `guides/*` — one side quoted, the second document names a
  third; reopened when the third is swept.

Recurring: contradiction (second sweep in a row) — the planning view lags the
process view.
```

Write the report in the corpus's working language; the shape above is the
contract, the words are the corpus's.
