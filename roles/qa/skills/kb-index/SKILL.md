---
name: kb-index
description: Find documentation fast in a large corpus — search document faces, then section bodies (BM25), walk links and relations, read grounded digests (3 to 8 facts), check freshness, and refresh the index. Use for where or what a document says, related documents, or index maintenance.
---

# kb-index

The map of the documentation: an index of document faces, section statistics of
the bodies, and the graph of links between documents.

The scripts live in the skill itself: the CLI is `<skill-dir>/scripts/kb.mjs`.

## How to search

1. Search:

   ```bash
   node "<skill-dir>/scripts/kb.mjs" search "runbook"
   ```

   `<skill-dir>` is the directory of this SKILL.md — the host reports it when
   the skill loads; resolve the path from there.

   The search is two-tier. Hits by the **face** of a document (id, title, gist,
   anchor, path) come first; hits found only in the **body** come after, ranked
   by BM25 over sections. Both matter: a term that lives only in a body — an
   identifier like `REQ-018` mentioned in passing, a term from the middle of a
   section — is found by the second tier.

   Output per hit: `id`, path, anchor (`§<heading>:<line>`), and a content line
   — the gist for a face hit, the **answering line** of the best section for a
   body hit (read straight from the file, cut around the query word). A snippet
   often answers the question without opening the document at all. A body hit
   is marked with a leading `~` — the match lives in the body, not on the face.
   The first five hits carry the full face; the rest of the list is paths only
   — widen it with `--limit <n>` (10 by default). A query that returns nothing
   prints `did you mean:` with the ids and slugs a small edit away — a
   transposed digit pair (`REQ-081` for `REQ-018`) is a typo, not a missing
   document.

   The corpus can be narrowed before the search: `--status draft`,
   `--type br`, `--service qc` (the frontmatter fields of the face) and
   `--updated-since 2026-11-01` (by the frontmatter's last-updated, else the
   file's modification day). A word with a leading `-` must not appear:
   `search gate -install` cuts the installation documents. For a machine
   consumer — another hook — `--json` on `search`, `map`, `path`, `delta` and `audit`
   returns the same data as structured JSON, no table parsing.

2. Map of a directory — when the request is wider than one document:

   ```bash
   node "<skill-dir>/scripts/kb.mjs" map docs/product/requirements
   ```

3. **Relations first** — how documents relate: read `kb.mjs related <path>` and the `## Related` block before guessing.

4. Read **from the anchor**, not from the top. The anchor is
   `§<heading>:<line>` — the line of the file. Read a window from the anchor;
   the index says how long the section is (`anchor.chars` in `index.json`).
   Do not read a whole document to decide whether it matters.

## The digest — the middle layer

A search hit whose record is fresh carries a `digest` tag beside the status
and the type (`[draft digest]`) — the document holds a **digest**: 3 to 8
facts in its frontmatter, each ending in a `[§<heading>]` anchor, stamped by
`digest-of` against the body. The tag means the middle layer exists and is
readable — start there instead of the body:

```bash
node "<skill-dir>/scripts/kb.mjs" digest "docs/<document>.md"
```

The output is the live verdict (read from the file, not from the index — it
may lag an edit): the state (`fresh`, `STALE`, `unverified`, `none`), the
numbered facts, the grounding issues under `issues:` when there are any, and
— always last — the `body hash`, the stamp to paste into `digest-of`. When a
fact answers the question, you are done; open the body only to quote at the
anchor the fact carries. The authoring rules and the write-time workflow live
in [references/digest.md](references/digest.md).

## Health — the knowledge contract

A project may hold some namespaces to the digest contract (`digestRequired`
in `.kbindex.json`): every document there must be `fresh` with no issues.
The corpus verdict:

```bash
node "<skill-dir>/scripts/kb.mjs" health
```

It prints the three contracts — **coverage** (documents without a digest or a
stamp), **freshness** (`stale` bodies), **grounding** (dead anchors, facts
over the limits) — lists the documents below the contract with their states
and issues, and ends with `verdict: pass | fail` (exit code stays 0; the
verdict is the output; without `digestRequired` it is `verdict: n/a`).

When a project is held to the contract, the Stop gate names both halves in
one block, in this order: the stale index first (rebuild it), then the
digests below the contract — refresh **each** digest with the `digest`
command (it prints what is wrong and the stamp), then rebuild **once**,
because the refreshed frontmatter changes the documents.

## How to walk the graph

The index holds the edges between documents in four kinds, never merged: **link** (a
markdown link), **ref** (a resolved relation field — `parent`, `depends_on`, `children`,
`br`, `us`, `supersedes`, `related`, `decisions`; `depends-on` with a hyphen reads as
`depends_on`), **mention** (a `.md` path in backticks, outside fenced code) and **weave**
(a typed edge of the marked `## Related` region kb-weave writes). A mention is weaker
than a link and never makes a document linked.

The neighbours (`related`), the chain (`path`), `backlinks`, `graph --json`
(`--kind`, `--mirrors`), `suggest` (`--orphans`, `--all`, `--emit-patch`),
`pass`/`coverage`, `export [--write]` and the mirror rule (`mirrorOf`) are in
[references/graph.md](references/graph.md). `suggest` is read-only and a
candidate, never a link; `--emit-patch` prints a block to paste. The CLI never
edits a document — the single exception is `export --write` for the map.


## When the document is not in the output

The face tier covers id, title, gist, anchor and path; the body tier covers the
section texts. A miss usually means the wording differs:

- search by the wording of the task, not by the term of the document;
- look at the map of the top-level directory — it lists the subdirectories.

## After editing a document

Inside a required namespace the duty is: edit the body, then refresh the
digest — `digest <document>` prints what is wrong and the stamp; refresh the
facts, paste the hash into `digest-of` — and rebuild once. Details in
[references/digest.md](references/digest.md).

```bash
node "<skill-dir>/scripts/kb.mjs" build
```

The divergence on demand — what the gate would block on, printed without
blocking:

```bash
node "<skill-dir>/scripts/kb.mjs" status
```

The index is not versioned and lives in `.kbindex/` of the project. The gates keep it
in sync — Claude Code, ZCode, and Codex block the end of the turn until it is rebuilt;
pi demands it at settle time; without a gate, run `build` by hand after editing docs.

## When the branch is not a base branch

A project may name its base branches (`baseBranches` in `.kbindex.json`). On any
other branch the Stop gate and git-watch stay silent — the index is the base
corpus's map, and rebuilding it after every edit of a branch that may never land
is noise. Two things replace the gate:

- every `search` prints `index: N changed, M added, K removed …` when the index
  lags the files — read it before trusting the hits;
- `kb.mjs delta` lists exactly those documents with their live faces. It is the
  task's working set: what your branch changed, nothing else.

```bash
node "<skill-dir>/scripts/kb.mjs" delta
```

On a base branch (or without `baseBranches`) the gates behave as always: rebuild
after an edit.

## When a document is searched by other words

The face searches what the document says about itself. When the words of the
task differ — a Russian term for an English id — add `aliases` to the
document's frontmatter (a list or a single string); the next `build` searches
them with the weight of the gist. Manual synonyms beat vector magic in a
corpus of exact identifiers.

## When a document has no gist

A document with no meaningful first paragraph shows an empty gist. **Write the lead
paragraph into the document itself**, not into the index — the index is derived, the
files are the source of truth, and the lead serves the human reader too.

Quality report — duplicate ids within one domain, template ids, ambiguous
relations, supersession, broken links, mirror groups without a canonical, orphans
and weak orphans (reached only by a mention), convention orphans, the classified
dependency cycles, status chains, hub documents by edge kind, load-bearing marks,
plan-closure candidates, drift stamps, relation-field spellings and candidates,
and freshness. Every counter names its criterion; the classes, their vocabulary
and the freshness semantics are documented in `references/audit.md`:

```bash
node "<skill-dir>/scripts/kb.mjs" audit        # add --json for machine output
```

The frontmatter contract of new documents is a report, never a gate — one rule per defect
(`no-id`, `id-in-prose`, `duplicate-id`, `empty-gist`, `hyphenated-relation`, `unresolvable-relation`, `dead-link`,
plus `unknown-doc-type` and `unknown-status` when `docTypes` / `statuses` are approved), exit code 0:

```bash
node "<skill-dir>/scripts/kb.mjs" lint docs    # optional path prefix, --json
```

## The link pass — coverage of the corpus

`pass` records every canonical document's hash and proposed targets in
`.kbindex/link-pass.json` (derived, never committed); `coverage` derives the
states at read time — `unprocessed`, `stale`, `pending`, `linked`, `mentioned`,
`no-suggestions` — and prints `verdict: pass | fail | unknown` (`unknown` when
the index lags the files). `pending` and `mentioned` never fail the verdict; a
proposal that became a typed edge counts as accepted with no ledger change. With
`linkPass: "enforce"` the Stop gate blocks a base branch while a document is
`unprocessed` or `stale` and names the `pass` command.

## Configuration

The project may hold a `.kbindex.json` — the roots, the include/exclude globs, the
digest namespaces, the convention globs, the gist length, the body tier: the
catalog of every field is in [references/config.md](references/config.md).
