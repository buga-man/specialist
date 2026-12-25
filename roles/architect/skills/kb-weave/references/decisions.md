# Decisions — the closed vocabulary, reasons, taxonomy, digests

## The closed edge vocabulary

An edge is typed or it is not written. Pick from:

| type | use for |
|---|---|
| `related` | a lateral link: these two documents belong together |
| `depends_on` | a document that waits for another (with an underscore — `lint` flags the hyphen) |
| `supersedes` | the new document replaces the old one (the old one must say `superseded`) |
| `parent` / `children` | the declared hierarchy of a chain or a plan |
| `decisions` | a document that records or rests on a decision record |
| `implements` | a plan that implements a concept or a spec |
| `part_of` | a decomposition piece of a checklist or a larger document |
| `governs` | a protocol or an index that governs the documents that follow it |
| `amends` | a document that amends another without replacing it |
| `addresses` / `resolves` | a signal answered by a plan phase or an SDD block |
| `copy_of` / `imported_from` | the same text imported from another repository |

A `supersedes` edge may be **scoped**: the old document need not call itself `superseded`,
and the reason names what exactly the replacement covers.

**What following an edge gives** — the legend a reason is written against: `depends_on` →
read this before; `decisions` → the rationale; `parent` → the scope; `related` → lateral
context; `supersedes` → the newer document wins; `addresses`/`resolves` → the signal is
answered there; `implements` → the concept it realises; `part_of` → the whole it belongs
to; `governs` → the rules it follows; `amends` → what it changes; `copy_of`/`imported_from`
→ where the text came from.

**Provenance and evidence.** Every accepted edge carries a `provenance` —
`explicit` (the document says it), `identifier` (a shared card, MR or code),
`structural` (the same package), `semantic` (the judge's inference) or `protocol` (the
index page every signal points at) — and an `evidence` reference `{ path, line }`:
the line that proves it. The ledger keeps the reference, never a quote; `verify` reads
the line from the file and prints it, and the `## Related` block carries it as a nested
`  - evidence: <path>:<line>` line under its edge. An edge without an evidence
reference is a `missing-evidence` finding: it is not written and not recorded — the
judgement must be re-checkable. A provenance outside the list is a finding and the edge
is not written; provenance itself stays optional.

**Section anchors.** A target may name a heading: `path#heading-anchor`, rendered as the
same fragment in the `## Related` href. `apply` refuses a fragment the target document
does not have (`unknown-anchor`).

A bare similarity score is a candidate, never an edge. A backticked path is a mention,
not an edge — a mention never makes a document `linked`. `related` and `decisions` are
symmetric: they never create a cycle or a status-chain finding.

The list is closed at write time too: a type outside it is an `edge-type` finding and the
edge is not written.

**The token form**: the target's `id` when it has one, else its **slug** (the file name
without the extension); a **path** is accepted too — `apply` resolves an exact path and a
path without its extension. (A frontmatter relation field is a different reader: it
tokenizes on `/`, so a path token there resolves to nothing.) A token that resolves to
several documents is ambiguous: `apply` reports it (`unresolved-target`) and writes no
line for it.

The rendered line's link text is the target's **title** when it has one, else its `id`,
else its slug — kb-index reads the block back as typed edges (kind `weave`, record
shape 10) and `kb.mjs related` prints the reason. A destination that holds a space or
a bracket is wrapped in `<>`.

**The target is canonical**: an edge never points at a mirror (`roles/**`) or at an
excluded document. A token that names a mirror resolves to the document it mirrors; a
target the configuration excludes is an `excluded-target` finding and no line is
written.

## The one-line reason rule

Every accepted edge and every rejected candidate carries **one line** — why, in words a
reviewer can check against the document:

- accepted: `related → B-1 — the review walks the plan it governs`
- rejected: `extensions/README.md — the index page mentions the host; not the object`

The reason is stored in the ledger (one line, collapsed) and rendered next to the edge
in the `## Related` block. A reason that only repeats the score is not a reason.

The rule is enforced at the write gate: an empty reason is an `empty-reason` finding and
one over 240 characters a `long-reason` finding. `apply` writes no such edge, and
`record` refuses the whole entry — so the document stays in the working set until the
decision is fixed, instead of leaving it with nothing written.

## The taxonomy — propose, never invent

`.kbindex.json` carries the approved lists:

- `docTypes`: spec, design, plan, adr, guide, arch-review, spec-review, quality-review;
- `statuses`: draft, proposed, approved, active, done, superseded.

A document's `docType` or `status` outside the list is a `lint` finding
(`unknown-doc-type`, `unknown-status`), and `apply` refuses to write it — the finding
names the approved values. An unapproved vocabulary is not a taxonomy: with an empty list
`apply` writes neither field (`unapproved-taxonomy`), and a missing value is a proposal
for the owner, not a guess. The written frontmatter key is **`doc-type`** (a ledger
`docType` is normalized to it). A review's verdict (`clean`, `findings`,
`rework-required`) is a separate `verdict` field, never a status.

## The portable ledger

`.kbindex/` is derived and erased by `kb.mjs clean`, so the memory of a wave survives
only if it is written somewhere else:

```bash
node "<skill-dir>/scripts/weave.mjs" ledger export .kbindex-weave.json   # an explicit destination
node "<skill-dir>/scripts/weave.mjs" ledger import .kbindex-weave.json
node "<skill-dir>/scripts/weave.mjs" ledger sync                        # from the Related blocks
```

`export` writes the ledger verbatim — schema 2, entries sorted, no timestamps, so a
second export of the same decisions is byte-identical; the destination is always named,
never a default. `import` merges it back: a local decision at the index's current hash
wins and nothing is deleted. `sync` rebuilds the **accepted** edges from the marked
`## Related` regions the build parsed (`weaveEdges`) — the committed truth, so a fresh
clone recovers the graph without any ledger; the rejections survive only through the
export.

## Digests

A digest is 3 to 8 facts in the frontmatter, each ending in a `[§<heading>]` anchor,
stamped by `digest-of`. Where the project asks (`digestRequired` namespaces, or a wave
the owner asked for) the agent writes the digest **into the document** and pastes the
body hash `kb.mjs digest <document>` prints — the stamp is never invented and the facts
never enter the ledger (the ledger records only `digests: { authored: true }`). A heading
is never renamed: the anchors cite it.

## The ledger

`.kbindex/weave-ledger.json` — derived, never committed, removed by `kb.mjs clean`. One
entry per judged document: `path`, `hash` (the index hash at record time — after
`apply`), `wave` (the wave it was judged in), `accepted` (target, type, reason),
`rejected` (target, reason), `metadata`
(field → value), `bodyEdits` (kind, summary), `proposals` (kind, target, reason),
`digests` (`authored`). One-line reasons only, never prose, never digest facts.
