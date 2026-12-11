---
digest:
  - "A product is one folder: `.product/` at its root holds the declaration, the catalog and the root-docs index; discovery is a realpath walk-up to `product.json`; manifest paths are relative, so the folder is portable. [§2. The product model]"
  - "Ownership is the aggregator (variant A): members keep `.kbindex/` and `.codemap/` as the sources of truth; `.product/` is derived and erasable and never copies document or code bodies. [§4. Ownership: the aggregator (variant A)]"
  - "Freshness is commits and content hashes, never mtime; a head reads from `.git/HEAD` without spawning when possible; a worktree's `.git` is a file and resolves through its gitdir. [§3. Contracts]"
  - "Excludes are three unioned layers — built-in defaults, manifest globs, the member's `.kbindex.json` — hashed into a fingerprint that joins the comparable state; re-inclusion does not exist. [§5. The exclude doctrine]"
  - "Search fans out over derived artifacts: `.kbindex/` via kb-core (same analyst bundle), `.codemap/` as a file contract, no change-impact import; every result carries a `fresh|STALE` stamp. [§6. Search: fan-out over derived artifacts only]"
  - "product init orchestrates: analyze, propose the manifest, one user question, question-free subagent waves of two, then product build; bootstrap stays untouched. [§8. `product init` — the orchestration (the skill's workflow)]"
  - "The product-gate Stop hook never blocks: it updates the member stamp silently and advises on manifest drift; the plan-context block tells every session the product exists and points to product search. [§9. Hooks]"
digest-of: 580b62a8890c4796f3cd2a12e4ab7dad9fd37157
---

# The product layer — a federated catalog over per-repo knowledge (0.62 skeleton)

- Date: 2026-12-10
- Status: draft (the plan `docs/plans/2026-12-10-product-layer-062.md` implements this spec)
- Decisions: ADR-0001 (the store as files behind one contract) · the user's rulings of
  2026-12-10 — the store lives in the product root; the ownership is the aggregator
  (variant A); the skeleton scope only; `product init` is its own orchestrator, bootstrap
  stays repo-level
- Spec for: the `product-index` skill, the `product.*` CLI, the plan-context product
  block, the `product-gate` hook

## 1. Context

Documentation and code knowledge live only inside their own repositories: each repo has a
repo-local kb-index (`.kbindex/`) and a derived code map (`.codemap/`), and a real task
("change the brakage contract") spans many repositories at once — the reference workspace
holds 22 git repositories under one folder plus unversioned root documents
(`service-contracts-map.md`, engine how-to dumps) and a large amount of junk. No question
can be answered across repositories today, and a document without a repository cannot
reach an agent at all. ADR-0001 already fixed the store's substrate: plain files outside
every repository, one query contract, no database, nothing loaded into git. This spec
cuts the first, skeleton release of that store for the one-folder product case.

## 2. The product model

- **A product is one folder.** The product root contains every member repository and the
  product's loose documents. Repositories scattered across the filesystem are out of
  scope by ruling; if ever earned, they are an adapter over the same contract (§13).
- The product layer lives in `<product-root>/.product/` — outside every repository, in
  the git sense untouched (the root is normally not a repository; if it ever becomes
  one, `.product/` joins the ignore list).
- **Discovery is walk-up**: from any cwd, climb parents (each step through `realpath`,
  so junctions cannot loop it) until `.product/product.json` is found or the filesystem
  root is reached. Not found → the repo-local behavior of today, byte for byte.
- The manifest paths are **relative** to the product root, so the folder is portable and
  renamable. Absolute paths and `..` escapes are rejected at load.

## 3. Contracts

- `product.json` — the declaration, owned by a person: `schema: 1`; a file carrying a
  higher `schema` is refused loudly with the number (no silent reinterpretation); a
  corrupt file is an error naming the parse position. Verified by §12.1.
- `members.json` — the catalog, derived and erasable: `schema: 1`; a corrupt or torn
  file is treated as absent and rebuilt from live, never fatal; a higher `schema` is
  ignored and rebuilt (forward-kill, never partially read). Verified by §12.2, §12.5.
- Freshness inputs are commit heads and content hashes only — mtime never enters.
  Verified by §12.2.
- The exclude union: a match in any of the three layers hides the path; the union
  fingerprint joins the comparable state. Verified by §12.4.
- Limits: none are added at this layer — the only caps are kb-core's own body-tier
  limits and §5.1's 1 MiB binary guard; the scan-scale bound (~10,000 documents per
  machine, ADR-0001) stays the shared ceiling. Verified by §12.6.

### 3.1 `product.json` (the declaration — a person owns it, `scan` only proposes)

```json
{
  "schema": 1,
  "product": "x5",
  "members": [
    { "name": "refbook", "path": "refbook", "kind": "repo" },
    { "name": "documentation", "path": "documentation", "kind": "repo",
      "excludes": ["archive/**"] },
    { "name": "review-reports", "path": "review-reports", "kind": "docs" }
  ],
  "excludes": ["tags-experiments/**"],
  "docs": ["*.md"]
}
```

- `kind`: `repo` (a git member) or `docs` (a document directory without git).
- `docs` — root-relative globs for the loose root documents; they form the built-in
  `product-docs` pseudo-member indexed into `.product/index/`.
- `excludes` — product-wide Layer 1 globs (§5). A member may add its own.
- A worktree (§5.3) is never a valid member — `scan` refuses to propose it.

### 3.2 `members.json` (the catalog — derived, erasable, rebuilt by `product build`)

```json
{
  "schema": 1,
  "manifestHash": "fnv1a-…",
  "members": {
    "refbook": {
      "head": "9f2c1a7",              // HEAD commit; null for kind docs
      "excludeFingerprint": "fnv1a-…", // the union fingerprint of §5.4
      "kbindex": "present|missing",
      "codemap": "present|missing",
      "docsHash": null                 // content hash; set for kind docs, null for repo
    }
  }
}
```

### 3.3 Freshness is commits and content hashes, never mtime

The x5 pilot measured it: `git checkout` resets mtimes — 251 false stale hits in one
sweep. `head` is read from disk without spawning when possible (`.git/HEAD` → ref →
loose ref file, then `packed-refs`, then `git rev-parse` as the fallback); a worktree's
`.git` is a *file* (`gitdir: …`) and resolves through it. `kind: docs` members stamp by
content hash. `kbindex`/`codemap` are presence marks in this release: the body-level
index-vs-disk staleness stays kb-gate's business (already enforced per repo at Stop), and
codemap staleness needs a head stamp inside `.codemap/` — a change-impact contract
change, deferred (§13).

## 4. Ownership: the aggregator (variant A)

- Every member keeps its own `.kbindex/` and `.codemap/` as the source of truth; the
  product layer owns only the declaration (§3.1), the catalog (§3.2), the root-documents
  index and — later — cross-repo edges. Replay and the 0.44 task semantics stay intact.
- `.product/` erases cleanly: `product build` rebuilds it. Bodies of documents and code
  are **never copied** into `.product/`; `Read` always goes to the member.

## 5. The exclude doctrine

Three layers, unioned; a union of any match hides the path. Re-inclusion does not exist
(simpler alternative rejected): if a Layer 0 default misfires for a repository, that is a
bug in the defaults — fixed centrally in the plugin, not configured around per product.

### 5.1 Layer 0 — built-in, not product-configurable

Directories: `node_modules`, `vendor`, `target`, `__pycache__`, `venv`, `.venv`,
`.gradle`, `dist`, `build`, `out`, `coverage`, `.next`, `.cache`, and the state
directories `.git`, `.svn`, `.hg`, `.kbindex`, `.codemap`, `.spec-gate`, `.product`.
Files: `*.min.js`, `*.map`, the lock files (`package-lock.json`, `yarn.lock`,
`pnpm-lock.yaml`, `Cargo.lock`, `poetry.lock`), binaries over 1 MiB by magic bytes.

### 5.2 Layer 1 — the manifest (global + per member), Layer 2 — the member's
`.kbindex.json` `exclude`. The matcher is kb-core's (`isExcluded` semantics) — one glob
dialect in the framework, not a new one.

### 5.3 Structural detection

- A worktree is a directory whose `.git` is a file — excluded as a duplicate of its
  parent repo, by Layer 0, automatically.
- Junctions and symlinks are skipped by `realpath` (the Windows trap).

### 5.4 The union fingerprint

The union of the three layers hashes into `excludeFingerprint` and joins the
comparable state — the 0.61.2 lesson lifted to the product level: an exclude change must
invalidate the catalog, not silently keep it "fresh".

### 5.5 Name patterns are proposals, never auto-exclusion

`scan` names candidates by convention (`wt-*`, `_wt-*`, `*-wt`, `*tmp*`, `*temp*`,
`*-old`, `*-backup`, `*archive*`, `*sandbox*`, `*playground*`, `*-experiments*`,
`*-scouts-*`, name-date suffixes) — and only a confirmed user decision writes them into
Layer 1.

### 5.6 Nothing is absorbed silently

`product build` prints the absorbed report (per layer: count, top patterns hit);
`product status` answers the reverse question "what am I not seeing and why" per path or
per pattern.

## 6. Search: fan-out over derived artifacts only

`product search <query>` fans out to every member and merges:

- **Documents tier** — the member's `.kbindex/` through kb-core's search entry points
  (the same functions the `kb.mjs` CLI calls; face tier + body tier with morphology).
  kb-core ships in the analyst bundle together with `product-index`, so the import is
  bundle-legal.
- **Code tier** — the member's derived map under `.codemap/`, read as a **file
  contract** (see `codemap-fs.mjs` for the shape): query tokens matched against module
  paths and top-level symbol names, deterministic. No import from `change-impact` —
  role bundles diverge, and the analyst bundle does not carry it. A member without the
  map is searched docs-only and labeled.
- **product-docs tier** — `.product/index/` (§7).

Every result line carries a stamp: `[refbook@9f2c1a7 · fresh]`, `[… · STALE]` (head
mismatch — searched anyway, honestly labeled), `[kong · не собран]` in the advisory
footer. Sort: tier, then member name. `--json` carries the same shape for machines.
Latency budget: on the fixture product the fan-out stays under 200 ms; the ADR-0001
signal (~200 ms per member search) is the trigger for an aggregate cache, not a
redesign. The budget is the steady-state search: the first fan-out over a freshly
built index also pays the V8 warm-up of the search path and the cold page cache of
the just-written indexes — a one-off cost, not the search latency — so the
measurement warms the path before it reads the clock. The semantic tier is a reserved slot: a third candidate source behind the same
contract, gated on the dependency ruling (vectors need a model or an API against the
zero-dependency policy); the earned signal is the cross-language miss rate (RU
documentation vs EN code, "бракераж" vs "rejection list") — §13.

## 7. Root documents and gists

`docs` globs (§3.1) index into `.product/index/` with the same kb-core build; freshness
is the content hash. Gists stay agent-written (the kb-index convention): the build
report shows gist coverage, and the missing gists are the checklist. Code-module
summaries are rejected for now: a script-generated summary rots with every commit of 22
repositories; "explain this module" stays agent work on demand. The semantic codemap
layer remains the 0.63 backlog item it already is.

## 8. `product init` — the orchestration (the skill's workflow)

1. **Analyze** the product root: git repositories at depth one, junk candidates by the
   §5.5 patterns, worktrees refused, root documents found. Propose the manifest.
2. **One user question**: run bootstrap/update over N repositories by subagents? The
   permission is asked once, here — never per member.
3. **Subagent waves of two** (the host concurrency limit): each subagent runs in its
   member — full bootstrap where `.spec-gate` is absent, refresh (rebuild the index,
   re-check the markers) where it exists. The subagent instruction is mechanical and
   explicitly question-free: the permission was granted by `product init`.
4. **`product build`**: the catalog, the member indexes where missing (agent-written
   gists come later, the report shows the coverage), the product-docs index, the
   absorbed report.
5. The report: members fresh/stale/missing, absorbed counts, what is proposed for
   Layer 1.

`product build` / `scan` / `status` / `search` remain plain deterministic commands —
bootstrap is not touched anywhere in this release; `product init` is the only entry that
orchestrates it.

## 9. Hooks

### 9.1 The plan-context product block

At session start, plan-context walks up from the project directory: marker =
`.product/product.json`. A member session gets one compact block (product name, member
count and the presence marks `kbindex`/`codemap` read from `members.json` — read-only,
no computation; the catalog stores no freshness field, staleness stays with
`product status`; the order: cross-repo questions start with `product search`; a
subagent sent to another member carries the product root and its member name). A
non-member repository under a found product gets the advisory line — advisory text,
never a question — at each session start while the repository is outside the manifest;
no state file keeps it (the no-state doctrine), and it disappears when the repository
joins. No marker → nothing. The block is silenced exactly when the global mode is `off`
(`readMode`); bare `.spec-gate` presence never silences it — every bootstrapped member
carries `.spec-gate`, and the block must reach them. The block budget stays one block.

### 9.2 `product-gate` — the Stop hook that never blocks

On Stop: walk-up; not a member → exit 0 silently (the whole check is a realpath walk-up
plus one head read — milliseconds). A member: compare the live head and the live
exclude fingerprint against the catalog; a difference updates `members.json` silently
(derived, free to recompute — nothing here may block); a manifest hash mismatch or a
missing member index produces one advisory line ("the manifest changed — product
build"; "kong is not indexed — product build kong"). Foreign members are never scanned
at Stop — their freshness lives in the stamps and in `product status`. The gate is
wired for the five hosts the kb-gate is wired for: the Claude Code `hooks.json` Stop
section (placed **before** the kb-gate entry — its work must run even when kb-gate
blocks), the Codex mirror, and the pi/omp extension twin. The verdicts live in
`product-gate-core.mjs`.

## 10. Commands

| Command | Does |
|---|---|
| `product scan` | discovery + classification + junk candidates → proposes `product.json` (written only with `--write`) |
| `product build` | catalog + member indexes where missing + product-docs index + the absorbed report |
| `product status` | the member table (head, kbindex, codemap, fresh/stale/missing) + the excluded summary |
| `product search <q>` | the fan-out (§6), stamped lines, `--json` |

## 11. Boundaries and risks

- **The manifest rots**: a new repository outside the manifest is invisible. The
  mitigations are the plan-context non-member advisory and `scan`; a gate is
  deliberately second (it may never come — "the gate comes second").
- **Silent absorption is the one forbidden behavior** — §5.6 is the check.
- **One folder is the model**: scattered repositories are not collected — ruled, §2.
- **Fan-out latency** grows with members; the budget and signal are in §6.
- **Windows traps**: junctions (realpath), worktree `.git` files, CRLF in fixtures —
  the matcher and the walker go through the same realpath discipline.
- **Bundle purity**: `product-index` imports kb-core only; the codemap side is a file
  contract; `change-impact` is not modified by this release at all.

## 12. Acceptance criteria

1. On the fixture product (three members, one worktree, one junk directory): `scan`
   proposes exactly the three members, names the junk candidate, refuses the worktree;
   `build` creates `members.json` + `.product/index`; `search` returns a cross-member
   hit with a correct stamp.
2. A committed edit in member B flips B's stamp to `STALE` in the search output —
   freshness is never silent.
3. With no `.product/` marker, kb search output is byte-identical to today (the
   skill-hurts check) and the plan-context block is absent.
4. The exclude union fingerprint changes when any layer changes — including the
   member's `.kbindex.json` (the 0.61.2 lesson, both sides).
5. `product-gate` on the fixture: a new head updates the catalog silently, exit 0, the
   whole hook under 25 ms; the manifest change produces the advisory line.
6. `npm test` green: `node --test` + check-extensions (no new dependencies) +
   skill-size (SKILL.md within the gate) + compliance (the role map matches the disk,
   the mirrors regenerated).
7. Live acceptance on the reference workspace, manual, outside CI: 22 repositories
   proposed, `tags-experiments/` named as a candidate, worktrees excluded, the engine
   how-to dumps proposed for `docs` ingestion. **No trace of the workspace may land in
   the plugin's artifacts** (the pilot rule).

## 13. Deferred, not adopted here

- Cross-repo edges, `related`/`path`/`impact` across members — 0.63 (the deterministic
  detectors first; the root's `service-contracts-map.md` class of documents is the seed).
- The `product audit` signal battery (unreferenced subtrees, duplicates, dump shapes)
  and the exclude/ingest curator — 0.63.
- `kind: experiment` demotion — 0.63.
- The codemap head stamp (a change-impact contract change) — 0.63.
- MCP server, web panel, cloud transport — 0.64+, behind the same query contract
  (ADR-0001).
- The semantic (vector) tier — the slot is reserved (§6); blocked on the dependency
  ruling, triggered by the cross-language miss rate.
- Code-module summaries — rejected (§7).
- The scattered-repositories adapter — only if ever earned (§2).
