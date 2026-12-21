# The sweep, stage by stage

The procedure behind `SKILL.md`. Read it before the first sweep of a corpus;
reread it when a sweep produces a report that another sweep must re-verify.

## Stage 1 — deterministic narrowing

Run `node "<kb-index-skill-dir>/scripts/kb.mjs" audit --json --project <corpus>`
once (`<kb-index-skill-dir>` — the kb-index skill's directory in the installed
plugin).
Everything the sweep needs starts from that object. Then the graph questions
(`related <id> --json`) and `search` by the element names Stage 2 pairs on.

How each field becomes a candidate — or is skipped:

| field | action |
|---|---|
| `statusChains` | **read and prove** — open both records, quote both statuses from frontmatter. Every row of the field is a finding candidate: a `proposed` child under an in-force parent is the measured shape — only a `draft` child is the pipeline's normal state; do not extend the draft-child doctrine to `proposed` |
| `brokenLinks` | **read and prove** — quote the link as written and the surrounding line; check whether a renamed target exists |
| `staleDrafts` | **read and prove** — only while `freshness.source` is `git`; the date story is in the audit's own criterion line |
| `drifted` | **read and prove** — same freshness condition; the body changed after the frontmatter's stamp |
| `duplicateIds` | **read and prove** — two records share an id inside one domain; quote both faces, propose which one renames |
| `cycleKinds[i]` = `mutual` or `unclassified` | **read and prove** — the corresponding `cycles[i]`; a declared hierarchy never reaches this row |
| `cycles[i]` under a `declared` kind | **skip** — the corpus's declared structure |
| `templateIds` | **skip** — placeholder-shaped ids are named, not collisions |
| `conventionOrphans` | **exempt** — the owner's stop-list already removed them from the noise class |
| `orphans` minus `conventionOrphans` | **grade** — the noise candidates (Stage 1.5 below) |
| `freshness.source` = `none` | **no freshness findings at all** — the audit names the reason; the report says so |

## Stage 1.5 — the noise grade

For every candidate from `orphans` minus `conventionOrphans`, grade into one
of the four kinds before anything is proposed:

1. **records** — protocols, decisions, statuses, meeting notes with facts.
   Never noise, whatever the inbound count. Nothing is proposed.
2. **convention material** — loaded by tooling convention: indexes, changelog
   stubs, generated notes, per-directory `INDEX` files. On a configured corpus
   the audit already exempted them (`conventionOrphans`). On an unconfigured
   corpus — the first sweep — discover them yourself: a path shape shared by
   many orphans (`meta/**`, `templates/**`, `generated/**`), a repeated file
   role across directories. State the assumption in the report, classify by it
   for this sweep, and propose the globs in the routing table.
3. **archive by design** — source briefs, input materials kept on purpose.
   Flag as archive; the owner decides.
4. **true noise** — empty-faced, unreferenced, superseded content. Propose
   with a one-line why; deletion is the owner's act, never the sweep's.

## Stage 2 — comparison

Build candidate pairs about the same element: a shared id stem, a shared
anchor, `related` edges, or the same proper name in two `search` hits. When
the corpus carries digests, `digest <path> --json` compares digest against
digest to pick the pair cheaply — then open both bodies. A digest points; the
body answers. The middle layer is a shortcut, never a source of truth.

## Stage 2.5 — superseded without an edge

Decisions in newer files often override older ones silently — no `supersedes`
edge is ever declared, and a reader cannot tell which document is in force.
When a Stage 2 pair is about the same element **and** its two sides disagree
**and** their change dates differ (the audit's `changed` dates on the search
hits and map rows), the pair is a `superseded-without-an-edge` candidate:

- quote both sides (Stage 3 rules apply — no quotes, no finding);
- name the change dates as facts (`changed 2026-11-15` vs `changed 2024-03-02`);
- route **edge** in the routing table: propose a `supersedes` edge from the
  newer document to the older — the owner hangs it, the index resolves it, and
  the next sweep re-verifies through the supersession class.

The date answers "which is newer"; the sweep answers "are these about the same
thing"; the owner decides whether the old one is truly superseded. A newer
document that does not actually contradict the older one is not a candidate —
recency alone overrides nothing.

## Stage 3 — proof

Every finding carries:

- a verbatim quote of at most two lines from **each** of its two documents,
  found as whitespace-insensitive substrings of the files;
- an anchor `file:§heading` for every quote;
- statuses restated as facts from frontmatter (`status: approved` is a fact;
  "should be approved" is not).

A smell without both quotes is not a finding: it goes to the set-aside list in
the report, with the reason. A candidate that reads clean on both sides is
dropped silently — the report lists findings, not non-findings.

## Grading the hubs

The audit's `hubs` keeps its in-degree order. Propose `load-bearing: true` in
the routing table for every hub document whose record lacks the mark; name the
already-marked ones under the summary. The owner confirms or rejects; the
sweep never edits frontmatter itself.

## The reading budget

Bodies are read at candidates only. A corpus of a few thousand documents is
swept through the audit's lists, `search` and `related` — never by reading the
corpus linearly. When a pair cannot be decided without reading more than the
kb-index budget allows, read the two §headings the anchors name and set the
rest aside.
