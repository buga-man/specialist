# The sanity report — format

The skeleton of `docs/kb/YYYY-MM-DD-corpus-sanity.md`, with one worked
example. The blocks, the caps and the re-verification duty follow the
repository's findings-report contract — `report-contract.md` beside this file;
this page keeps only what is the sweep's own.

## Frontmatter

```yaml
---
id: KB-SANITY-<NNN>        # the report is itself a corpus document
title: Corpus sanity
status: draft
---
```

## Body

1. **The summary table** — class × count × route, one row per finding class.

   | class | count | route |
   |---|---|---|
   | contradiction | 1 | fix |
   | stale draft | 2 | fix |
   | noise candidate | 3 | delete — owner decides |

2. **The findings** — every finding carries a verbatim quote of at most two
   lines from each of its two documents, anchored `file:§heading`:

   > **C-001 The receiving dock capacity disagrees** — the process view says
   > 40, the plan says 60.
   > `warehouse/CONTRA-A.md` §Receiving: "The receiving dock handles 40
   > pallets per shift."
   > `warehouse/CONTRA-B.md` §Receiving: "The receiving dock handles 60
   > pallets per shift."

3. **The routing table** — finding → route (`fix` / `edge` / `delete` /
   `wontfix`) → the proposed act. The owner decides; the sweep never edits or
   deletes a corpus document itself.

4. **The set-aside list** — smells without both quotes, with the reason each
   was set aside.

5. **The lines the report contract owns** — the overflow line past the cap,
   the `Re-verified:` line over the previous report's findings (closed / not
   closed / fixed with regression), and the `Recurring:` line of finding
   classes. When `freshness.source` was `none`, the report says so and carries
   no freshness findings.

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

| class | count | route |
|---|---|---|
| contradiction | 1 | fix |
| stale draft | 2 | fix |
| noise candidate | 3 | delete — owner decides |

## Findings

### C-001 The receiving dock capacity disagrees

The process view says 40, the plan says 60.
`warehouse/CONTRA-A.md` §Receiving: "The receiving dock handles 40 pallets
per shift."
`warehouse/CONTRA-B.md` §Receiving: "The receiving dock handles 60 pallets
per shift."

## Routing

| finding | route | proposed act |
|---|---|---|
| C-001 | fix | reconcile the two numbers in the planning view |
| N-001..N-003 | delete | three unreferenced superseded notes — the owner disposes |

## Set aside

- naming drift in `guides/*` — one side quoted, the second document names a
  third; reopened when the third is swept.

Re-verified: KB-SANITY-006 — 2 closed, 0 not closed, 0 fixed with regression.
Recurring: contradiction (second sweep in a row) — the planning view lags the
process view.
```

Write the report in the corpus's working language; the shape above is the
contract, the words are the corpus's.
