# ADR-0001: The central store is a filesystem of snapshots behind one query contract

- Date: 2026-12-03
- Status: accepted (2026-12-10 — the user accepted the product-layer skeleton; the substrate
  ruled as designed, the body shape narrowed per the amendment below)
- Deciders: the user — the substrate on 2026-12-03, the narrowing on 2026-12-10; drafted by the
  agent from the architecture conversation of 2026-12-03
- Spec: docs/product-layer-design.md

## Context

Documentation and task data live only inside their own repositories: each has a repo-local
kb-index, and a task is a spec topic spread over `docs/specs`, `docs/tests`, `docs/qa`,
`docs/plans` and `docs/decisions`, so no question can be answered across repositories and a
document without a repository cannot reach an agent at all. The central store (working
name: hub) answers that — a namespace per project, several repositories per namespace,
uploaded documents, a web panel for people — under the user's constraints: nothing of it may
load git, it starts local, and it must later move to cloud storage with an MCP server
without a redesign. Two assets shape the choice: the kb-index core
(`skills/kb-index/scripts/lib/kb-core.mjs`) is pure and reusable, and the zero-dependency
policy is gated (`scripts/check-extensions.mjs`). No spec exists for the store yet; this
record is written ahead of it — when the store's specs land they list this record in
`decisions:` and the Spec line takes their section.

## Decision

We will keep the store's data — documentation snapshots, uploaded documents, task views —
as plain files in a machine-level directory outside every repository: one self-contained
directory per namespace, holding manifests and content-addressed blobs, with no database
service and nothing committed to git. Every consumer — the CLI, the MCP server, the web
panel — goes through one query contract carried by one pure core, so the cloud backend is
the same layout in a bucket plus a push/pull transport.

## Alternatives considered

- **A git repository as the store** — history, transport and backup come free / it is
  exactly the git load the user ruled out: every sync is a commit, and two machines
  syncing at once is a merge / lost on the constraint before the trade-off was weighed.
- **A SQLite database file** — transactions, indexed queries and FTS5 body search in one
  file / a binary nobody can read with `Read` or grep; it does not sync between machines
  and does not map onto object storage, so the cloud move needs an export layer on top /
  lost: at today's scale (hundreds of documents; the measured reference corpus is 1,796)
  the query power buys nothing, and the cloud path is the requirement. It stays the named
  replacement for the body-search tier if that tier outgrows a full scan.
- **A vector database (the Milvus class)** — approximate nearest-neighbour search at
  millions of vectors, managed cloud offerings / a separate service to run, results that
  are not reproducible in tests, and embeddings that need an external API or a local
  model / lost: the corpus is two to three orders of magnitude below where it pays; if
  vectors are ever earned, they are one more derived artifact behind the same contract.
- **No store — the repo-local kb-index alone** — zero new surface / blind across
  repositories and unable to hold documents without a repository / lost: cross-repository
  search is the requirement, not an optimization.

## Amendment — 2026-12-10, the one-folder product case

The product-layer rulings narrow two load-bearing elements of the decided shape for the
case "the whole product lives in one folder": the store lives **in the product root**
(`.product/`), not in a machine-level directory, and the ownership is the **aggregator**
(repository documents keep their repo-local `.kbindex`/`.codemap` as the source of truth —
the store holds the declaration, the catalog stamps and the root-documents index, and
never copies bodies). The snapshot duplication and its explicit-sync consequence are
replaced for repository documents; the blob tier remains the shape for documents without
a repository (the web-panel tier, deferred). The substrate stands unchanged: plain files,
one query contract, no database service, nothing loaded into git. A future feature
building from this record's literal body (a machine-level hub holding content-addressed
blobs) reads the amendment first.

## Consequences

- Positive: the store is readable by people and agents with plain tools — an index entry
  opens with `Read`, a question answers to grep; zero dependencies, so it runs on every
  host the plugin supports; a namespace directory is self-contained, which makes backup,
  transfer and access control one unit; a document's history is free (one blob per
  version); the cloud backend reuses the layout instead of redesigning it.
- Negative: there are no indexed queries — search is a full scan of each namespace's
  derived index, and the body tier costs about 7 KB of term statistics per document
  (895 KB for 128 records in this repository), which bounds the shape at roughly 10,000
  documents per machine (an estimate, not a measurement); every published document exists
  twice, in its repository and in the store, kept together by an explicit sync; freshness
  has to be computed and shown on every result, because a snapshot can be stale.
- Risks: a corpus that outgrows the scan, or a second machine writing at the same time,
  forces a real migration — manifests and blobs into a database, with the consumers
  shielded by the contract but the stored data not. The early signals: search latency
  above roughly 200 ms on a real corpus, sync time growing with repository size, and
  results stamped `changed` on documents their readers believe current.
