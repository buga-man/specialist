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

A bare similarity score is a candidate, never an edge. A backticked path is a mention,
not an edge — a mention never makes a document `linked`. `related` and `decisions` are
symmetric: they never create a cycle or a status-chain finding.

**The token form**: the target's `id` when it has one, else its path. A token that
resolves to several documents is ambiguous — never guess; name the candidate and leave
it unresolved for the owner.

## The one-line reason rule

Every accepted edge and every rejected candidate carries **one line** — why, in words a
reviewer can check against the document:

- accepted: `related → B-1 — the review walks the plan it governs`
- rejected: `extensions/README.md — the index page mentions the host; not the object`

The reason is stored in the ledger (one line, collapsed) and rendered next to the edge
in the `## Related` block. A reason that only repeats the score is not a reason.

## The taxonomy — propose, never invent

`.kbindex.json` carries the approved lists:

- `docTypes`: `spec`, `design`, `plan`, `adr`, `guide`, `arch-review`, `spec-review`,
  `quality-review`;
- `statuses`: `draft`, `proposed`, `approved`, `active`, `done`, `superseded`.

A document's `docType` or `status` outside the list is a `lint` finding
(`unknown-doc-type`, `unknown-status`), never a value the skill writes. An unapproved
vocabulary is not a taxonomy — a missing value is a proposal for the owner, not a guess.
The written frontmatter key is **`doc-type`**. A review's verdict (`clean`, `findings`,
`rework-required`) is a separate `verdict` field, never a status.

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
`apply`), `accepted` (target, type, reason), `rejected` (target, reason), `metadata`
(field → value), `bodyEdits` (kind, summary), `proposals` (kind, target, reason),
`digests` (`authored`). One-line reasons only, never prose, never digest facts.
