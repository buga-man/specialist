# The graph — links, mentions, relations, suggestions, the map

The index holds the edges between documents in four kinds, never merged:

- **link** — a markdown link `[text](path.md)`;
- **ref** — a resolved frontmatter relation field: `parent`, `depends_on`,
  `children`, `br`, `us`, `supersedes`, `related`, `decisions`;
- **mention** — a `.md` path named in backticks (outside fenced code);
- **weave** — a typed edge of the marked `## Related` region kb-weave writes
  (`- <type>: [<token>](<href>) — <reason>`); the type is the edge's `key` and the
  reason rides on the record (`weaveEdges`, shape 10).

A mention is a weaker statement than a link — an example path is not a relation — so a
mention never makes a document `linked` and never ends an orphan in the strict count.

`supersedes` is the chain edge — the new document names the old one, and `audit` reports
an edge whose target is missing, ambiguous, or not marked `superseded`. `related` and
`decisions` are symmetric: they enter the graph but stay out of the cycle and status-chain
checks. `depends-on` with a hyphen is read as `depends_on` (the same canonical key in the
ref); `lint` reports the spelling.

The scripts live in the skill itself — `<skill-dir>/scripts/kb.mjs`, where
`<skill-dir>` is the directory of the SKILL.md (the host reports it when the skill
loads; resolve the path from there).

## Neighbours of a document

What it points at and what points at it, each with its gist on the line below:

```bash
node "<skill-dir>/scripts/kb.mjs" related "docs/req/REQ-015.md"
```

The gist decides the follow-up: most neighbours are visited only to be ruled out,
and now they are ruled out from the output. Arguments resolve to a path, a unique
`id` or a unique file slug (`related REQ-015` works too). An ambiguous `id`
comes back with the list of candidates — pick one, do not guess.

## Chain between two documents

The shortest path across the corpus:

```bash
node "<skill-dir>/scripts/kb.mjs" path "REQ-015" "ADR-007"
```

Use it when two documents are related but the middle of the chain is unknown.

## Who points at a document

```bash
node "<skill-dir>/scripts/kb.mjs" backlinks "docs/hooks.md"
node "<skill-dir>/scripts/kb.mjs" backlinks "docs/hooks.md" --json
```

Grouped by kind (link, ref, weave, mention) with the counts; an ambiguous argument returns the
candidates, never a guess. Both this command and `graph` print the stale-index stamp when
the index lags the files.

## The edge list as data

```bash
node "<skill-dir>/scripts/kb.mjs" graph --json
node "<skill-dir>/scripts/kb.mjs" graph --kind mention --json
node "<skill-dir>/scripts/kb.mjs" graph --mirrors --json
```

Canonical documents only by default; `--mirrors` shows the raw view with the derived
copies (`mirrorOf`) as nodes of their own.

## Typed edges — the marked `## Related` region

`kb-weave` writes a document's typed edges into one marked region:

```
<!-- kb-weave:related -->
## Related

- related: [REQ-015](req/REQ-015.md) — the review walks the plan it governs
<!-- /kb-weave:related -->
```

`build` parses that region into `record.weaveEdges` (`{ target, type, reason, anchor }`)
and `buildGraph` emits them as kind `weave`, weighed like a resolved relation in `path`.
`related` prints the reason beside the edge, `backlinks` and `graph` count the kind, and
`search` appends a `relations:` suffix to a hit that carries typed edges. Only the marked
region is read: a hand-written `## Related` is prose, and a marker named inside a fence or
without a region of its own yields nothing. The link text is the target's id, else its
slug — never a title, so the line stays a token the parser reads back.

`build` also writes `.kbindex/weave-edges.json` (`{ schema: 1, documents, edges }`) when
the index holds at least one typed edge, and removes it when it holds none — the cheap
marker a session-start hook tests with one `existsSync`.

## Mirrors — one document, several paths

A derived tree (`"derived": ["roles/**"]` in `.kbindex.json`) repeats its sources. Inside
one content-hash group the record outside the derived globs is the **canonical** document
and every other member carries `mirrorOf: <canonical path>`. A group with no canonical
member, or with several, is unmarked and reported by `audit` (`mirrorFindings`) — a wrong
pick would hide the live document behind a stale copy, so nothing is guessed. Search,
suggestions, hubs, orphans and the exported map count canonical documents only; an edge
that points at a mirror is remapped to its canonical document.

## Suggestions — lexical neighbours, read-only

```bash
node "<skill-dir>/scripts/kb.mjs" suggest "docs/kb-index-design.md" --limit 5
node "<skill-dir>/scripts/kb.mjs" suggest --orphans
node "<skill-dir>/scripts/kb.mjs" suggest --all --json
node "<skill-dir>/scripts/kb.mjs" suggest "docs/kb-index-design.md" --emit-patch
```

TF-IDF over the document-level term maps of `sections.json`, cosine similarity, the
shared terms as the reason — no embeddings, no network, no write. `--orphans` suggests for
every strict orphan, `--all` for every canonical document (sorted by path). A mirror is
never suggested; its canonical document is.

`--emit-patch` prints a ready-to-paste `related: [...]` frontmatter line and a
`## Related` block with the reason on each line — a proposal for a human or an agent to
paste; **`kb.mjs` never edits a document**. A target the document already declares is
dropped.

## The link pass and its ledger

```bash
node "<skill-dir>/scripts/kb.mjs" pass
node "<skill-dir>/scripts/kb.mjs" coverage --json
```

`pass` records, per canonical document, the hash it was processed at and the proposed
targets (`.kbindex/link-pass.json` — paths, hashes and proposals only; no prose, no
scores). A second pass over an unchanged corpus rewrites the file byte-identically. The
ledger is derived and never committed: `clean` removes it with the store.

`coverage` derives the state at read time and never trusts a stored verdict:

| state | meaning |
|---|---|
| `unprocessed` | no ledger entry |
| `stale` | the record's hash differs from the ledger's |
| `pending` | proposals exist and none became a typed edge |
| `linked` | at least one typed edge (markdown link or resolved relation) exists |
| `mentioned` | only mention edges exist — reported, never counted as `linked` |
| `no-suggestions` | the pass proposed nothing above the threshold |

`verdict: pass` means no canonical document is `unprocessed` or `stale` — `pending` and
`mentioned` never fail it. On an index that diverges from disk `coverage` answers
`verdict: unknown` with the stale-index stamp instead of a verdict.

## The exported knowledge map

```bash
node "<skill-dir>/scripts/kb.mjs" export            # print the map
node "<skill-dir>/scripts/kb.mjs" export --write    # write the configured path
```

`.kbindex/` ignores itself, so the link knowledge never reaches git. The map is the
committed artifact a human reads instead: the canonical documents per directory, hubs
with their backlinks, orphans strict and weak, broken links, mirror groups — paths and
counts only, a deterministic header (no timestamp, no git hash). The file is excluded
from body indexing and listed in `conventions` through `.kbindex.json`, so the map never
indexes itself. `compliance.mjs` compares the committed map with a fresh in-process render
and reports a stale map.

## Declared but unread relation fields

`audit` prints two lists beside the broken links: `relationSpellings` (a hyphenated
relation key read under its canonical name) and `relationCandidates` (a frontmatter key
the resolver does not read whose value names an existing id or corpus path). A candidate
is printed as a candidate, never as a defect.
