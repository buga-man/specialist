# The three knowledge indexes — kb-index, codestyle, product-index

Three indexes keep a project's knowledge usable: the map of the documentation, the
conventions of the code, and the federated catalog over the repositories of one product.
All three are derived artifacts — the files are the source of truth, and a derived
artifact is never regenerated from its previous version. Each one carries a signal that
tells you when it lags.

Companions: [task-flow.md](task-flow.md), [roles-and-skills.md](roles-and-skills.md).

## At a glance

| Index | Answers | Lives in | Kept fresh by | CLI |
|---|---|---|---|---|
| `kb-index` | where something is documented, what a document knows, whether the knowledge is fresh | `.kbindex/` (not versioned) | the `kb-gate` Stop block, the `git-watch` signal, the search stamp | `skills/kb-index/scripts/kb.mjs` |
| `codestyle` | how this repository writes code | `CODESTYLE.md` (committed) | the `codestyle-reminder` session line, the `git-watch` signal | `skills/codestyle/scripts/codestyle.mjs` |
| `product-index` | where something lives across the repositories of one product folder | `.product/` at the product root (derived, erasable) | `product build`, the never-blocking `product-gate` stamp | `skills/product-index/scripts/product.mjs` |

## kb-index — the map of the documentation

The index holds three things: the **face** of every document (id, title, gist, anchor), the
**section statistics** of the bodies, and the **graph** of links and relations between
documents. It never decides whether a document matters — it makes finding the right one
cheap, so nobody reads whole documents to find out.

### Searching

```bash
node "<skill-dir>/scripts/kb.mjs" search "runbook"
```

The search is two-tier. Hits by the **face** (id, title, gist, anchor, path) come first;
hits found only in the **body** come after, ranked by BM25 over sections and marked with a
leading `~`. Both matter — an identifier mentioned in passing (`REQ-018`) lives only in a
body.

Each hit prints `id`, path, the anchor `§<heading>:<line>` and a content line: the gist
for a face hit, the answering line of the best section for a body hit. The first five hits
carry the full face, the rest are paths only — widen with `--limit <n>` (10 by default). A
query that returns nothing prints `did you mean:` with the ids and slugs a small edit away.

Narrow the corpus before searching with `--status draft`, `--type br`, `--service qc`,
`--updated-since 2026-11-01`; a word with a leading `-` must not appear
(`search gate -install`); `--json` returns the same data structured, for another hook.

**Read from the anchor, not from the top.** The anchor is a line of the file, and the index
records how long the section is. Reading a window from the anchor is the normal way to
answer; reading the whole document to decide whether it matters is the failure the index
exists to prevent.

When the index lags the files, every search prints a stamp
(`index: 1 changed, 0 added, 0 removed since the last build — these hits may lag the
files; kb.mjs delta lists them`). Read it before trusting the hits.

### The commands

| Command | What it does |
|---|---|
| `build` | rebuild the index, the sections and the maps; prints the report |
| `search <query>` | find documents by their face, then by their body sections |
| `map <dir>` | the map of a directory — when the request is wider than one document |
| `digest <path\|id>` | the live verdict over one document's digest and its body hash — and the stamp to paste into `digest-of` |
| `health` | the knowledge contract over the `digestRequired` namespaces |
| `related <path\|id>` | the documents linked to and from one document, each with its gist |
| `path <a> <b>` | the shortest chain of documents between two |
| `status` | the index-vs-disk divergence, printed without the gate |
| `delta` | the documents the index does not describe: changed, added, removed, with their live faces |
| `audit` | the quality report: duplicate ids, broken links, supersession, orphans, stale drafts, cycles, freshness (`--json` for machine output) |
| `clean` | remove `.kbindex` |

### The digest — the middle layer

A search hit whose record is fresh carries a `digest` tag (`[draft digest]`): the document
holds a **digest** — 3 to 8 facts in its frontmatter, each ending in a `[§<heading>]`
anchor, stamped by `digest-of` against the body.

```yaml
---
id: REQ-015
title: Pass-through point
status: draft
digest:
  - "The point serves vehicles under 3.5 t only; heavier ones go to the north gate. [§Scope]"
  - "The checkpoint answers the carrier within 20 minutes. [§Service level]"
digest-of: 147d1d94fceb
---
```

The tag means the middle layer is readable — answer from the digest and open the body only
to quote at the anchor a fact carries. The four states:

| State | What it means | What it asks for |
|---|---|---|
| `none` | the document carries no digest | write the facts, then stamp |
| `unverified` | facts without a `digest-of` stamp | run `digest`, paste the hash |
| `stale` | the body changed after the stamp | re-read the body, refresh the facts, stamp again |
| `fresh` | the stamp matches the body | nothing — the middle layer is readable |

The write-time workflow: edit the body first → `kb.mjs digest <document>` (it prints what
is wrong and, always last, the `body hash`) → refresh the facts so each is one claim with
a live anchor → paste the hash into `digest-of` → rebuild the index once.

The stamp covers the body only, so a metadata edit never stales the digest and rewriting
the digest never stales itself. One fact is one claim a reader can act on — not a table of
contents and not the status (the face already carries it, and a status fact reads stale the
day the status flips). A fact proves that its section exists, not that the claim is true:
write facts you can quote the body for.

### Health — the knowledge contract

A project may hold some namespaces to the digest contract (`digestRequired` in
`.kbindex.json`): every document there must be `fresh` with no issues.

```bash
node "<skill-dir>/scripts/kb.mjs" health
```

It prints the three contracts — **coverage** (documents without a digest or a stamp),
**freshness** (`stale` bodies), **grounding** (dead anchors, facts over the limits) — lists
the documents below the contract, and ends with `verdict: pass | fail` (or `n/a` without
`digestRequired`).

### The graph

The index holds four edge kinds, never merged: **link** (a markdown link), **ref** (a
resolved relation field — `parent`, `depends_on`, `children`, `br`, `us`, `supersedes`,
`related`, `decisions`; `depends-on` is read as `depends_on`), **weave** (a typed edge in
a document's marked `## Related` block, written by kb-weave) and **mention** (a `.md`
path in backticks outside fenced code). A mention is weaker than a link and never makes a
document linked or ends an orphan in the strict count (`orphans` and `weakOrphans` are
printed as two numbers).

`related`, `path`, `backlinks` and `graph --json` (`--kind`, `--mirrors`) are the graph
commands; `supersedes` is the chain edge — `audit` reports an edge whose target is
missing, ambiguous, or not marked `superseded`.

### Linking the corpus — suggestions, the pass, the map

Three read-mostly tools turn the scattered documents into one network:

- **`suggest`** — lexical neighbours from shared rare terms (TF-IDF over section term
  maps), each with its reason. `--emit-patch` prints a ready-to-paste `related:` line and
  `## Related` block. **The tool proposes and never edits a document** — approving a
  proposal stays a human decision.
- **`pass` / `coverage`** — the link pass records each canonical document's hash and
  proposals in `.kbindex/link-pass.json` (derived, never committed); `coverage` derives
  `unprocessed`, `stale`, `pending`, `linked`, `mentioned`, `no-suggestions` and
  `verdict: pass | fail | unknown`. `pending` and `mentioned` never fail the verdict.
  With `linkPass: "enforce"` the Stop gate gains a third half on base branches.
- **`export [--write]`** — the committed knowledge map (`docs/KNOWLEDGE-MAP.md`): the
  canonical documents per directory, hubs with backlinks, orphans, broken links, mirror
  groups, a deterministic header. It is the one file the tool writes outside `.kbindex/`,
  under an explicit flag; `compliance.mjs` compares it with a fresh render and reports a
  stale map. The map never indexes itself (`exclude` + `conventions`).

**Mirrors.** A derived tree (`"derived": ["roles/**"]`) repeats its sources; the copy gets
`mirrorOf` and the canonical document keeps the counts and the edges.

### Configuration — `.kbindex.json`

| Field | What it decides |
|---|---|
| `roots` | the top-level directories that are indexed |
| `include` | the path patterns that are indexed |
| `exclude` | paths indexed **without their body** — no gist, anchor, links or section terms (customer material the plugin must not copy anywhere) |
| `digestRequired` | the namespaces held to the digest contract |
| `baseBranches` | the branches on which the Stop gate and the git-watch signal enforce a fresh index; empty means every branch |
| `conventions` | convention-material globs: the audit keeps `orphans` complete and names the exempt subset the `docs-audit` sanity sweep reads |
| `derived` | the globs of derived trees (copies of canonical documents) — the copy gets `mirrorOf`, the source owns the counts |
| `docTypes` | the approved `doc-type` vocabulary — a document's `docType` outside it is an `unknown-doc-type` lint finding and kb-weave refuses to write it; empty means nothing is approved yet |
| `statuses` | the approved `status` vocabulary, the same contract as `docTypes` (`unknown-status`) |
| `entityFields` | the frontmatter fields the identifier map reads beside the body's identifiers (`["source", "origin"]` by default) |
| `knowledgeMap` | the path `kb.mjs export --write` writes the knowledge map to (`docs/KNOWLEDGE-MAP.md` by default) |
| `linkPass` | `"report"` (default, silent) or `"enforce"`: the Stop gate blocks a base branch while a canonical document is unprocessed or stale |
| `gistMaxChars` | how long the gist of a map row may be (120 by default) |
| `bodySearch` | `false` turns the body tier off — face-only search |

### Branch scope

On a branch that is not a base branch the Stop gate and the git-watch index signal stay
silent: the index describes the base corpus, and rebuilding it after every edit of a branch
that may never land is noise. Two things replace the gate — the **search stamp** (above) and
`kb.mjs delta`, which lists exactly the documents the branch changed, each with its live
face read from the file. On a base branch, or without `baseBranches`, the gates behave as
always: rebuild after an edit.

### What keeps it honest

- **`kb-gate`** reconciles `.kbindex/index.json` with the disk by hashes. A document
  changed, appeared or disappeared → the end of the turn is blocked with the rebuild
  command; with `digestRequired` the same block names the digests below the contract and
  the way forward (refresh each digest, then rebuild once). Without an index, at
  `stop_hook_active`, and on any error — silent. On pi the block arrives as a follow-up
  turn at settle; on oh-my-pi as a blocking `session_stop` with a budget of two refusals.
- **`git-watch`** appends the staleness signal after a tree-changing git operation
  (commit, checkout, merge, rebase, pull, reset, cherry-pick, stash pop).
- **`plan-context`** names, at session start, the open plan's cited documents that sit
  below the digest contract.
- **Without a gate** (skills-only installs), run `kb.mjs build` by hand after editing docs.

## codestyle — how this repository writes code

`CODESTYLE.md` describes how the repo *writes*, never how it *should*. The audience is an
agent executing a task with fresh context: it sees the task and the spec, not the
repository's habits, and the document is how it writes code indistinguishable from the
repo's own.

### Hard rules

- **A rule without evidence does not exist.** Every rule cites `file:line` (or a commit)
  where the repo does exactly that.
- **Generate never reads the previous `CODESTYLE.md`.** The source is the code. Verify
  reads it — it re-checks an existing document.
- **Lint and format configs are the primary source.** What eslint / prettier / ruff /
  editorconfig / tsconfig already enforce goes into the Sources table and is not retold.
- **`CLAUDE.md` / `AGENTS.md` are normative** — their style sections are authority, not
  material to re-derive.
- **The ceiling is 150 body lines** after the frontmatter; density beats completeness.

### The artifact

```markdown
---
codestyle: 1
generated: YYYY-MM-DD
base: <HEAD commit at generation time>
---
```

The frontmatter is the machine anchor for freshness. The section skeleton is fixed —
Sources, Structure, Naming, Language idioms, Errors, Tests, Comments, Commits,
Anti-patterns, Agent readability — and section 10 carries measured facts (file sizes, unique
greppable names, why-comments) for the repo's other reader: an agent that navigates by grep
and reads in capped chunks.

### The two modes

**Generate** — when the document is absent or the user asks for a rebuild: read agent
instructions and configs → `git log` (~100 commits) for the commit format and a sample
weighted toward recent → sample 15–25 files → draft the rules, each with evidence
(`codestyle.mjs scan` supplies the section-10 numbers) → verify against a held-out sample
(the anti-hallucination gate: a rule the held-out files contradict is deleted or marked
module-local) → write and commit with `base` = HEAD.

**Verify** — the cheap pass, normally a reaction to the session reminder: read the verdict →
walk the rules against the commits since `base` (update the evidence that moved, delete
rules the code stopped following, add rules for a new dominant pattern, re-run `scan`) →
report the outcome ("24 rules: 22 confirmed, 1 updated, 1 removed") without rewriting the
document → commit with bumped `generated` and `base`.

```bash
node "<skill-dir>/scripts/codestyle.mjs" status   # {"doc":"missing"|"broken"|...,"git":false}
node "<skill-dir>/scripts/codestyle.mjs" scan     # code-file count, the largest file, the oversized list
```

`"git": false` means freshness is unknown — report that, do not guess.

### What keeps it honest

- **`codestyle-reminder`** (SessionStart) counts code commits from the recorded `base` and
  injects one line when the threshold is reached — 30 code commits or 30 days. It never
  blocks; the verdict is `codestyle.mjs status`.
- **`git-watch`** signals a stale `CODESTYLE.md` after a tree-changing git operation. The
  document is committed, so the signal asks the user rather than rebuilding.
- **The reviewers read it.** A violated CODESTYLE MUST principle is "changes required" for
  `spec-review` and a blocker on its own for `review-code`.
- **The writer scribes it.** `docs-audit` keeps review memory — recurring finding classes
  become anti-patterns — and maintains the versioned Principles section with a SemVer bump.
- **`retro`** writes judgment conventions here; mechanical friction becomes a check instead.

## product-index — one product, many repositories

A **product** is one folder holding several repositories. The product layer
(`.product/` at the product root) federates the per-repository kb-indexes and codemaps:
one manifest declares the members, one catalog stamps their freshness, one search fans out
over all of them with honest per-member stamps. The store is derived and erasable —
`product build` rebuilds it, and bodies are never copied into it.

| Command | What it does |
|---|---|
| `product scan [--write]` | depth-one discovery of the product root: git members, docs members, junk-named candidates (proposals, never auto-exclusions), worktrees refused. `--write` creates `product.json`; an existing manifest switches scan to delta mode |
| `product build` | ensures every member's `.kbindex` (fresh in-process build), builds the root-documents index into `.product/index/`, writes the catalog (`members.json`, commit stamps + exclude fingerprints), prints the absorbed report — nothing hides silently |
| `product status [--why <path>]` | the member table (head, kbindex, codemap, fresh/STALE/uncataloged) and the reverse question: which layer and pattern hide a path, or that nothing does |
| `product search <query> [--json]` | the fan-out: documents through each member's `.kbindex` (face + body tiers), code through each member's derived `.codemap/index.json`, plus the product-docs tier. Every line carries `[name@head · fresh\|STALE]`; the footer names what is not collected. Never auto-builds at search time |

### The init workflow

1. **Analyze** — `product scan` in the product root; read the proposal with the user
   (members, junk candidates, worktrees refused).
2. **One user question** — bootstrap or refresh over N repositories by subagents? The
   permission is asked once, never per member.
3. **Subagent waves of two** (the host's concurrency limit). Each subagent works one member,
   mechanically and question-free: where `.spec-gate` exists it refreshes, where it does not
   it runs `bootstrap`. It reports freshness, not questions.
4. **`product build`** — the catalog, the member indexes, the root-documents index, the
   absorbed report.
5. **The report** — members fresh / STALE / uncataloged, absorbed counts per layer, what
   still needs a build.

### Reading the stamps

`[refbook@9f2c1a7 · fresh]` — the catalog's head matches the member's live HEAD.
`[alpha@44e0d21 · STALE]` — the member moved after the last build; the hits are shown
anyway and honestly labeled — re-run `product build` to re-stamp. `uncataloged` — the
member joined after the last build. Freshness is commit heads and content hashes; mtime
never enters.

### Boundaries

- A member not in the manifest is invisible by design; the plan-context advisory and
  `product scan` surface it.
- `product-gate` never blocks: it updates the member stamp silently and advises once on
  manifest drift or a missing member index.
- The plan-context block tells every member session that the product exists and to search
  it first.

## How the three fit together

`bootstrap` wires the first two in one confirmed pass — `CODESTYLE.md` through the
codestyle generate flow (written uncommitted; committing stays the user's command) and the
kb-index build — and `product init` runs bootstrap or a refresh in every member.

A typical session: `plan-context` orients the session on the active plan and the gate mode
→ the question "where is this documented?" is answered by `kb.mjs search` (or
`product search` across repositories), reading from the anchor or the digest rather than
the whole document → code is written the way the repo writes it, with `CODESTYLE.md` open
→ after edits and git operations the signals speak: rebuild the index, refresh a digest,
CODESTYLE.md may be stale.

**When a signal or a gate speaks:**

| What you see | What to run |
|---|---|
| the turn was blocked: the documentation index is stale | `kb.mjs build` |
| the block names digests below the contract | `kb.mjs digest <document>` for each named document, paste the printed `body hash` into `digest-of`, then `build` once |
| a search prints `index: N changed, M added, K removed` | read the stamp; `kb.mjs delta` lists exactly those documents |
| "CODESTYLE.md may be stale" | `codestyle.mjs status`, then the verify mode — regenerate only from the code, never from the old document |
| `kb.mjs audit` findings | fix the documents; the index follows on the next `build` |
| a product hit is stamped `STALE` or a member is `uncataloged` | `product build` |
| "which layer hides this path?" | `product status --why <path>` |

## Cheat sheet

```bash
# documentation
node "<skill-dir>/scripts/kb.mjs" search "query" [--limit 20] [--status draft] [--json]
node "<skill-dir>/scripts/kb.mjs" map docs/product/requirements
node "<skill-dir>/scripts/kb.mjs" digest docs/req/REQ-015.md
node "<skill-dir>/scripts/kb.mjs" health
node "<skill-dir>/scripts/kb.mjs" related REQ-015
node "<skill-dir>/scripts/kb.mjs" path REQ-015 ADR-007
node "<skill-dir>/scripts/kb.mjs" status
node "<skill-dir>/scripts/kb.mjs" delta
node "<skill-dir>/scripts/kb.mjs" audit --json
node "<skill-dir>/scripts/kb.mjs" build

# conventions
node "<skill-dir>/scripts/codestyle.mjs" status
node "<skill-dir>/scripts/codestyle.mjs" scan

# product
node "<skill-dir>/scripts/product.mjs" scan [--write]
node "<skill-dir>/scripts/product.mjs" build
node "<skill-dir>/scripts/product.mjs" status [--why <path>]
node "<skill-dir>/scripts/product.mjs" search "query" [--json]
```

`<skill-dir>` is the directory of the skill's `SKILL.md` — the host reports it when the
skill loads; resolve the path from there.
