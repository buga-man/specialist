# The audit — classes, criteria, vocabulary

`kb.mjs audit` reports the corpus's health. Every counter line names its
criterion in a parenthesized clause; the text and the `--json` object come
from one report, so they never diverge. This page is the reference for what
each class means and where its judgment lives.

## The classes

- **duplicate ids within one domain** — two records under one top-level
  directory share an id. The grouping is per domain (the top-level path
  segment, the resolver's own rule): the same id under two domains is not a
  collision. `duplicateIds` in the JSON.
- **template ids** — placeholder-shaped `*-NNN` ids (`SPEC-NNN`) that repeat.
  A template, never a collision; named apart so the sweep can skip them.
  `templateIds` in the JSON.
- **ambiguous refs** — a relation token that matches several documents.
- **supersession** — a `supersedes` edge whose target is missing, ambiguous,
  or not superseded.
- **broken links** — a target that is neither a known document nor a file on
  disk, after percent-decoding. Link targets decode percent escapes before
  they resolve (a `%20` target names the spaced file; a literal `%20` file
  name wins over its decoded reading); a miss is reported as written. Only
  canonical documents are opened: a mirror repeats its source (its broken links
  would be counted once per copy) and an excluded document is never read beyond
  its metadata, so neither contributes. `mirrorDocuments` and
  `excludedDocuments` in the JSON name how many records were skipped.
- **orphan documents** — nothing points at them: no link and no relation
  resolves to them. The list is the complete structural fact; the indented
  `under a conventions glob` line names the subset exempt from the noise
  class (`conventionOrphans` in the JSON).
- **dependency cycles** — resolved relations that return to their start.
  Three kinds, `cycleKinds` aligned to `cycles` and counted in
  `cycleClasses`: `declared` — two records, `children` one way and `parent`
  back (the corpus's declared hierarchy; counted, not listed); `mutual` — two
  records, each the other's `depends_on`; `unclassified` — everything else,
  including three-record cycles and a pair both naming the other as `parent`.
  The rows list the mutual and unclassified cycles only.
- **status chains** — an `approved` / `accepted` / `active` / `final` record
  resting on a `draft` / `proposed` one: through its `parent`, through a sole
  `depends_on` (one token exactly), or through a `children` entry whose
  target is `proposed`. A `draft` child of an in-force record is the
  pipeline's normal state, not a finding; unresolved targets and statuses
  outside both lists are silent. `statusChains` in the JSON.
- **hub documents** — most pointed at: in-degree over links and resolved
  relations, in-degree order kept. A hub whose record carries the
  load-bearing verdict shows `[load-bearing]` on its row.
- **load-bearing documents** — marked `load-bearing: true` in the frontmatter;
  the verdict reads `true` only from that word (`loadBearing` in the JSON and
  in the record, shape 5). Opt-in: the sweep proposes, the owner confirms.
- **documents without gist / without anchor** — no description, no summary,
  no prose paragraph; no `##` or `###` section.

## Freshness — how the documents are dated

The freshness predicates read the documents' **change dates**, not the
filesystem clock: the mtime is the checkout time on a fresh clone, which
fired a quarter of a real corpus as false drift.

- A document's change date is the latest git **author** date among the
  commits that touch it — the committer date moves to today for every commit
  a rebase or an amend carries, the author date survives.
- A document with an uncommitted change, or without a commit, is dated by the
  local calendar day of its last edit.
- When git cannot answer, the predicates are silent and the audit says why:
  `not a git repository`, `shallow history` (a depth-1 clone dates every file
  with the HEAD commit), `the history walk failed (…)`. The JSON carries
  `freshness: { source, reason, committed, edited }`; `n/a` in the text never
  means "the old wrong answer".

## The builder — the corpus of tests and evaluations

`skills/kb-index/scripts/lib/kb-fixture.mjs` generates a messy corpus — two
domains, percent-encoded and Cyrillic paths, a CRLF body, frontmatter-less
documents, dated commits, every audit class planted once — into a directory
it is given, and prints the answer key of everything it planted:

```bash
node "<skill-dir>/scripts/lib/kb-fixture.mjs" <dir> [--documents N]
```

The acceptance test holds `audit --json` against that key; evaluations and
A/B runs build their corpora with the same builder, into a scratch directory
outside any repository.
