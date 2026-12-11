---
name: docs-sanity
description: "Corpus-wide documentation sanity. Use when the user asks to sweep a documentation corpus for inconsistencies, outdated statements or noise (\"check the docs for contradictions\", \"what is outdated here\", \"sweep the documentation\", \"find noise candidates\"), asks which documents are convention material versus true noise, or asks to re-verify the findings of a previous sweep. Narrow candidates deterministically with the kb-index audit, then judge — every finding carries a quote of at most two lines from both sides, and deletion is always the owner's act. Not for finding where something is documented (kb-index), not for one feature's spec chain (spec-review), not for one feature's manual or spec sync (tech-writer), not for the environment after the work is done (retro)."
---

# docs-sanity

A repeatable discipline for sweeping a documentation corpus: narrow the
candidates deterministically, compare what the corpus says about the same
thing, prove every finding with quotes, grade significance, report, and route.
The audit's output is **candidates, never findings** — the judgment is the
sweep's.

The unschooled baseline fails in measured, repeatable ways: it reads a corpus
linearly and drowns in orphans (most of a real corpus's inbound-free documents
are convention material), reports smells without quotes, and re-finds last
run's findings instead of re-verifying them. This skill exists to stop exactly
that. The method lives in `references/sweep.md`, the report shape in
`references/report-format.md`, and the findings-report contract — verbatim, as
every report here reads it — in `references/report-contract.md`.

## Stage 1 — narrow deterministically

Run the audit and the graph queries before reading anything. The CLI is
`node "<kb-index-skill-dir>/scripts/kb.mjs"` — `<kb-index-skill-dir>` is the
kb-index skill's directory in the installed plugin; the sweep works through the
documented commands only — `audit --json`, `search`, `related`, `digest`.

Candidates come from these `audit --json` fields:

| field | meaning for the sweep |
|---|---|
| `statusChains` | an in-force record resting on a draft or proposed one — read and prove |
| `brokenLinks` | dead cross-references — read and prove |
| `staleDrafts`, `drifted` | freshness findings; only while `freshness.source` is `git` |
| `duplicateIds` | id collisions inside one domain — read and prove |
| `cycleKinds` with `mutual` / `unclassified` | dependency cycles that need a reader's judgment |
| `orphans` minus `conventionOrphans` | the noise candidates |

Skip these — they are the corpus's own structure, not its problems: cycles
whose kind is `declared`, `templateIds`, the `conventionOrphans` themselves.

## Stage 2 — compare

Find pairs about the same element: two documents describing the same thing
(share an id stem, an anchor, a name, or a `related` edge). When the corpus
carries digests, compare digest against digest to pick the pair — then read
both bodies: a digest points, the body answers. The middle layer is a
shortcut, never a source of truth. A pair whose sides disagree and whose
change dates differ is a superseded-without-an-edge candidate — route an
edge (`references/sweep.md`, Stage 2.5); recency alone overrides nothing.

## Stage 3 — prove

Every finding carries a verbatim quote of at most two lines from **both**
sides, each anchored as `file:§heading`. A smell without quotes is not a
finding — it goes to the set-aside list. Statuses are read from frontmatter
and restated as facts, never assumptions. Bodies are read at candidates only,
under the kb-index reading budget; the sweep never reads a corpus linearly.

## Noise — four kinds, one stop-list

Orphan-by-itself is not noise. Grade every candidate into one kind:

- **records** — protocols, decisions, statuses; never noise regardless of
  inbound count;
- **convention material** — loaded by tooling convention, not by links; the
  `.kbindex.json` key `conventions` names the globs, and the audit's
  `conventionOrphans` lists what the owner already exempted;
- **archive by design** — source briefs and the like; flagged, the owner
  decides;
- **true noise** — empty-faced, unreferenced, superseded content; a candidate
  with a one-line why.

On a corpus without the `conventions` key — the first sweep — identify the
convention material from the orphan list yourself (path shape, repeated file
roles), state the assumption in the report, classify by it for this sweep, and
propose the `conventions` globs in the routing table. Deletion is never
automatic; the skill never deletes.

## Significance — a proposal, not a number

Significance is a verdict, not a scalar. The audit lists the hub documents and
the `loadBearing` marks; propose `load-bearing: true` for the hub documents
that lack the mark and name the marked ones in the report. The owner confirms
or rejects — nothing is auto-assigned.

## The report

Write `docs/kb/YYYY-MM-DD-corpus-sanity.md` in the swept corpus, frontmatter
`id: KB-SANITY-<NNN>` — the report is itself a corpus document, so the next
sweep opens it: re-verify each finding of the previous report (closed / not
closed / fixed with regression), dedup by scenario, and carry a `Recurring:`
line of finding classes. A previous report is input, never truth. The blocks,
the caps and the re-verification duty follow the repository's findings-report
contract (`references/report-contract.md`); the skeleton with a worked example
is `references/report-format.md`.

Report core: Summary / Findings / Verdict / Next actions.

The sections, in order: `## Summary` — the BLUF and the summary table
(class × count × route);
`## Findings` — the C-xxx findings with quotes from both sides, the
`Re-verified:` line opening the section on a re-sweep; `## Verdict` — this
sweep keeps no scale, so the section states the terminal fact: the counts by
route and the chain-health statement; the routing table (fix / edge / delete /
wontfix — the owner decides) rides between Verdict and Next actions;
`## Next actions` — what the user owes: the fix, edge and delete decisions are
the owner's, never the sweep's; `## Set aside` — the smells without both
quotes. The final line is the `Recurring:` review-memory line. Write the
report in the corpus's working language.

## Caps

- The documented commands only — `audit --json`, `search`, `related`,
  `digest`; no hooks, no side effects.
- Bodies at candidates only, under the kb-index reading budget.
- A quote of at most two lines, from both sides of every finding.
- A document is never deleted; the routing table proposes, the owner disposes.
