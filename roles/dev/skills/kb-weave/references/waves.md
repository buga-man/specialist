# Waves — batching, priority, budget, resumability

## The working set

The planner reads the index and the section statistics as held (never builds). The
working set is every canonical document **without a recorded decision at its current
hash** — the weave ledger, not the link pass, decides what a wave still owes. A mirror
(`mirrorOf`) and an excluded document never enter a batch; `--prefix <dir>` confines the
set to a subtree.

`coverage` answering `unknown` (the index lags the files) or a missing index plans
nothing; the command says so and prints nothing else.

## Order and batches

Ordered by value, then by directory affinity (directory, then path):

1. **orphans** — strict orphans: no markdown link and no resolved relation reaches them;
2. **hubs** — documents two or more typed edges point at;
3. **no-digest** — documents without a fresh digest (`digestState !== fresh`);
4. **rest** — everything else.

Batches hold **10 to 20** documents by directory affinity: the ordered list is split into
the fewest balanced batches that respect the maximum (a corpus smaller than ten is one
batch). No document lands in two batches, none is dropped.

`--limit N` bounds the run over the ordered working set: the first N documents are planned.

## What a batch carries

Per document:

- **face** — `id`, `title`, `status`, `docType`, `gist`, `anchor`, `lastUpdated`;
- **digest** — the facts when the digest is fresh, else `null` (read the face, then the
  digest, then the body at the anchor — never a linear read);
- **candidates** — the lexical suggestions for that document: path, score and the shared
  terms that produced the match (a candidate, never an edge);
- **edges** — links, resolved refs and mentions the document already has.

## The wave

Every ledger entry carries the **wave** it was judged in — a number, never a timestamp, so a
second record of the same state stays byte-identical. `record` opens the next wave
(`--wave <n>` names one explicitly), `verify` reports the last wave and `--wave <n>` names
another, and `apply` without a decisions file applies the last wave only. A ledger written
before waves existed still reads: its entries carry no wave and answer as wave 0.

A document that re-enters the working set after a hash change carries its previous decision
(`previous` in `plan --json`): the re-judge starts from what was already accepted and
rejected instead of from nothing.

**The judged hash.** `plan --json` prints each document's `hash`; a decisions entry may carry it as
`judgedHash`, and `apply` refuses a mismatch (`stale-decision`) unless `--force` — a document
that changed between judging and applying is never written blind. `record` takes the hash
from the index, so it refuses while the index diverges from the files; `--rebuild` builds and
records in one step.

**The face of a candidate.** Every candidate carries the target's title, gist line, anchor, doc-type and
status — a rejection costs no file read. A body-only document gets an anchor from its first
heading, else from a leading `key: value` block (the inbox format), and its title from the same
place. A lexical candidate needs two shared rare terms that are not format boilerplate
(signal headers, generic verbs) or a score above the floor (0.3 by default —
`plan --min-score <n>` raises it); **zero candidates is a legitimate
answer**, and `plan --candidates <n>` (default 5) widens the list.

**The candidate kinds.** A candidate is `lexical` (the shared rare terms), `entity` (the
identifier both documents name — `Ф1-RB-09`, `!54`, `ADR-001`, or a frontmatter
`source`/`origin` — with the two lines that prove it) or `structural` (a document that
links here, a document that names this one through a relation field, and — only with
`plan --siblings` — a package sibling; same-directory documents stay off by default,
offered to every document of a package they would flood the judge with cliques).
A target the document already links or declares is never a candidate. `build` writes the
identifier map to `.kbindex/entities.json` — paths and lines only.

**The measurement.** `verify` prints three lines: `network:` (judged of canonical, documents with a typed
edge, edges by type, the reciprocal share of symmetric edges, orphans, weak components),
`precision@5:` (accepted of candidates, with the rejections by class) and `cost:` (the plan
payload's byte size, candidates, rejections — no invented token estimate). A rejection may
carry a class from the closed list `not-the-object | index-page | same-vocabulary |
already-linked | transitive | duplicate-direction | out-of-scope | other`; a class outside it
is a finding, never a silent `other`.

**The human view.** `weave graph --html --out <file>` writes one self-contained page: the
ego graph of a document, the delta of a wave (new edges highlighted, rejections listed,
reasons and provenance on hover) or the whole corpus with its clusters. The page embeds
the same model as `<script type="application/json">` — the agent reads the JSON, never
the markup — and renders byte-identically: no timestamp, no random seed. The corpus page
defaults to the configured `knowledgeGraph` path (`docs/KNOWLEDGE-MAP.html`) and is a
committed artifact a parity check can guard; the wave page is written once beside the wave
report (`verify --out <file>` writes that report), stamped with its wave and the commit.

**The queries.** `weave neighbors <path> [--type <t>]` prints a document's typed edges both
ways with their reasons; `weave explain <a> <b>` the cheapest chain with edge labels;
`weave context <path|id> [--depth <n>]` the neighbourhood as a tree. All three answer
`--json`, and all three read the committed blocks with the ledger's decisions over them —
so they work on a fresh clone, where the ledger is gone.

**The reciprocal side.** A symmetric edge (`related`, `decisions`) accepted on one side is
written into the target's `## Related` region in the same `apply`: the write merges into the
existing region, may only add a line, is idempotent, and never touches a mirror or an
excluded document. The target is not marked judged — the decision that wrote it records
`reciprocal: [{ to, type, reason }]`, and `verify` names every document written outside the
batch. `parent`/`children` stay one-sided unless the judge writes both.

## Budget and resumability

- **Resume from the ledger.** A document with a decision entry at its current hash is not
  in the working set; a changed hash makes the entry stale and brings the document back.
- **`--limit` per run** keeps one session affordable; the next `plan` picks up what is
  left.
- **Rejections are stored.** Without them every run re-proposes the same noise and pays
  for it twice.
- **Scope by prefix.** `plan --prefix <dir>` confines the working set to a subtree; the
  plan prints every batch with its size so the owner sees the coverage before anything is
  judged.

## The scout grant

For a wave wider than one batch, ask the owner **once**, when the missions are known:
may scouts fan out over the batches, and how many? One question, with the count.

- An answer with a count → the `scouts` protocol: one read-only scout per batch, the
  grant is the count.
- No answer (or no fan-out support) → work sequentially in this context, and say so in
  the report.
- A scout judges; it never edits — recording and applying stay in this session.
