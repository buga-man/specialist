---
id: codemap-changes-trace-coverage
children: []
status: deferred
last-updated: 2026-12-21
---

# codemap v3 — change mapping, symbol trace, coverage honesty

- Date: 2026-12-15
- Status: deferred — kept as a ready-to-execute plan; execution postponed by the owner on 2026-12-21. Design (D1–D10) and tasks are unchanged; re-approve before Task 1.
- Source: the CBM review of 2026-12-15 (codebase-memory-mcp landing page and
  README) and the user's pick of three borrowable ideas — A, B, D. No separate
  business/system spec exists for this small increment; D1–D10 below record the
  decisions the plan translates.
- Repository: buga-man/specialist
- Branch: feat/codemap-v3 — created from main before Task 1, one branch for the
  whole plan
- Execution: serial, one session; one task = one commit, in order; each task is
  executable by a fresh agent holding this plan and the task alone.
- Ambiguity: halt and ask — none found blocking; D1–D10 record the defaults taken.

## Source of record

The user reviewed https://deusdata.github.io/codebase-memory-mcp/ against our
derived code map (`skills/change-impact/scripts/codemap.mjs`) and selected three
ideas to bring into a plan:

- **A — diff → affected symbols + blast radius** (CBM `detect_changes`).
- **B — multi-hop symbol call trace** (CBM `trace_path`).
- **D — coverage honesty** (CBM `check_index_coverage`: a clean result means no
  recorded gap, not proof of completeness).

Not selected: C (file outline / code snippet) and E (test-file linkage); the
semantic layer, extra languages, LSP, docs/infra graph, snapshots, Cypher and
Lens stay outside — the not-adopted ledger of
`docs/plans/2026-12-08-codemap-deterministic.md` and the framework-pack
boundary of `docs/plans/2026-12-10-codemap-python-rust.md` still hold.

## Constraints

1. Zero npm dependencies; pure core without I/O; the file+git layer stays
   `lib/codemap-fs.mjs`; the CLI stays thin (`codemap.mjs`).
2. No index shape bump: `CODEMAP_SHAPE_VERSION` stays 1 and the stored record
   `{ hash, bytes, mtime, exports, imports, symbols, calls }` is unchanged; new
   data is derived at graph-build time. `.codemap/index.json` stays the file
   contract `product-index` reads.
3. Deterministic output: every list has a stated sort; two builds of an untouched
   tree stay byte-identical; no timestamps.
4. Unicode identifiers and CRLF-safe; output through `Buffer.from(text, "utf8")`;
   child processes through `spawnSync` with an argument array, `encoding: "utf8"`,
   `windowsHide: true` (CODESTYLE §4).
5. CLI conventions of the tool: hand-rolled `parseArgs`, exit 0 ok / 1 runtime /
   2 usage, one data object rendered to text and `--json`; query commands
   auto-build on a missing or stale map.
6. Scripts stay under 500 lines (CODESTYLE §10); SKILL.md within 220 lines /
   13 KiB.
7. Node 22: `node --test` gets explicit file paths, never directory arguments.
8. Role trees are derived: `roles/dev/skills/change-impact/` is rebuilt by
   `node scripts/compliance.mjs --fix` from committed skills only (WIP guard).

## Review focus

- The diff parser's loud failures: binary, mode-only and submodule entries have
  no hunks and must surface in `skipped`, never vanish; a removed line whose
  content starts with `--` must not be read as a `---` header (consume hunk
  bodies by their line counts).
- Deletion-only hunks (`newCount === 0`): does the probe line attribute the
  change to the enclosing symbol, never to a neighbour, and never invent a line
  outside the file?
- The merged impact closure: min depth per path wins; the `via` comes from the
  occurrence that produced that depth; ties break by root path order.
- Trace termination and honesty: visited set stops a↔b cycles, the depth cap is
  respected, a top-level caller (`from: null`) is shown but never expanded, and
  two same-name definitions both seed the walk.
- Coverage parity: `graph.unresolved` is the sum of `unresolvedDetail.calls`;
  zero unresolved yields `[]` and no `note:` line, so existing text outputs stay
  byte-identical for a clean project.
- Existing text assertions in the CLI tests stay green without edits (additive
  output only where the feature exists).

## Design

- **D1 — A is a pure diff module plus one core query plus a git reader.**
  `lib/codemap-diff.mjs` (pure): `parseUnifiedDiff(text) → { files, skipped }`;
  `files: [{ oldPath, newPath, hunks: [{ oldStart, oldCount, newStart, newCount }] }]`
  in diff order; `skipped: [{ header }]` keeps the `diff --git ...` line of any
  entry without hunks (binary, mode-only, submodule). Paths strip the `a/`/`b/`
  prefixes; `/dev/null` becomes null; `modified` / `added` / `deleted` is derived
  from null paths. The CLI invokes git with `-C <projectDir> -c
  core.quotepath=false diff --unified=0 --no-renames --no-color --no-ext-diff
  --relative <base> --`, base defaulting to `HEAD`, so paths are
  project-relative posix keys. Blind spots stated in the header: untracked files
  never appear in `git diff` (use `impact <path>` for them); quoted/exotic paths
  are not unquoted.
- **D2 — how diff lines find symbols.** For a hunk with `newCount > 0` every
  new-side line `newStart .. newStart + newCount - 1` is a mapped line; a
  deletion-only hunk (`newCount === 0`) probes the single line
  `max(1, newStart)` — the deletion point after the shift. A symbol is touched
  when `symbol.line <= L <= symbol.end` for some mapped line. An added file maps
  its whole new side. A deleted file is listed with `mapped: false`: it is absent
  from the freshly built graph, so it has no symbols and no impact closure —
  said out loud, not hidden. Any other file outside the map (unsupported
  extension, excluded, outside roots) is `mapped: false` too.
- **D3 — `changesOf(graph, parsed)` in core** returns
  `{ files: [{ path, status, mapped, ranges: [[from, to], ...], symbols: [{ name, kind, line }] }], symbols: [{ file, name, kind, line }], callers: [{ file, from, line, to, targetFile }], impact: [{ path, depth, via }], skipped: [{ header }] }`.
  `status` is `added | deleted | modified`. `ranges` are the mapped new-side
  ranges. `symbols` is the flat touched list sorted by file, line, name.
  `callers` is one hop of call sites of touched symbols via `callEdges`, sorted
  by file, line, from, to. `impact` is the union of `impactClosure` over the
  mapped changed files: min depth per path wins, `via` from the occurrence that
  produced that depth, ties broken by root path order; sorted by depth then path.
  `skipped` passes through.
- **D4 — command `changes [--base <ref>]`.** Default base `HEAD`; a base starting
  with `-` is a usage error (exit 2), `--base` without a value likewise. Not a
  git work tree or git missing → runtime error (exit 1) naming git's first
  stderr line. Empty diff → exit 0, text `changes of <base>: no changes`. The
  JSON object: `{ command: "changes", base, files, symbols, callers, impact, skipped, unresolved, rebuilt, summary }`
  (unresolved per D9). Auto-builds like every query command. Text lines:
  `changes of <base> — N files changed, M symbols touched`; per touched symbol
  `  <status> <path>:<line> <name> (<kind>)`; unmapped files
  `  <status> <path> — not mapped`; `  skipped: <header>`; call sites
  `call sites of touched symbols: X` then
  `  <file>:<line> from <from or (module top level)> -> <to>`; impact closure
  `impact: P files in the reverse-dep closure` then `  depth d: <path>` with the
  existing via suffix; the rebuilt line as in impact.
- **D5 — B is two pure queries over one explicit edge list.**
  `callEdges(graph) → [{ file, from, to, targetFile, line }]` (file = caller
  file, from = caller symbol or null, to = callee symbol, targetFile = defining
  file; a local call targets the caller file), sorted file, line, from, to.
  `traceCallers(graph, name, depth = 3) → { name, direction: "callers", depth, definedIn, items: [{ depth, file, from, line }] }`
  — reverse BFS from every definition of `name`; an item is a call site reached
  at depth 1..depth; a null `from` (module top level) is shown and never
  expanded; visited nodes stop cycles.
  `traceCallees(graph, name, depth = 3) → { name, direction: "callees", depth, definedIn, items: [{ depth, file, to, targetFile, line }] }`
  — forward BFS; an item is an outgoing call site reached at depth; expansion
  continues through the callee node. `definedIn` carries the callersOf shape
  (`{ file, kind, line, exported }`). `callersOf` keeps its current shape and
  behavior.
- **D6 — command `trace <name> [--direction callers|callees] [--depth N]`.**
  Defaults: callers, 3. Depth must be an integer 1..15, anything else a usage
  error (exit 2); an unknown direction and an unknown flag likewise. Defined
  nowhere and no items → exit 1 `symbol not mapped`, same as callers. Text:
  `trace <direction> of <name> (depth N)`, the `defined in:` block as callers,
  then `  depth d: <file>:<line> from <from or (module top level)>` for callers
  and `  depth d: <file>:<line> -> <to> (<targetFile>)` for callees. JSON:
  `{ command: "trace", direction, depth, name, definedIn, items, unresolved, rebuilt, summary }`.
- **D7 — the fs layer gains `readGitDiff(projectDir, base = "HEAD")`.** It
  spawns git with the D1 arguments via `spawnSync(..., { encoding: "utf8", windowsHide: true })`,
  throws an `Error` carrying git's first stderr line on non-zero status, and
  returns stdout unparsed.
- **D8 — D is detail, not a new store.** `buildGraph` keeps `unresolved`
  numeric and adds `unresolvedDetail: [{ spec, calls, files: [posix...] }]`,
  sorted by spec, files unique and sorted; `unresolved` equals the sum of
  `calls`. `buildIndex` summary adds `unresolvedDetail`; nothing new is stored
  in the index. New pure `coverageOf(graph) → { files, byLang: { js, py, rs }, symbols, calls, unresolved, specs }`
  counts from the records (`specs` = `unresolvedDetail`).
- **D9 — where coverage shows up.** `build` text keeps `unresolved calls: N` and
  prints up to 10 spec lines `  <spec> — X call(s) in Y file(s)` plus
  `  ... and K more (see --json)`; `build --json` adds `unresolvedDetail`.
  `status`: when the index exists, JSON adds `coverage` and text appends
  `  coverage: N files (js a, py b, rs c), S symbols, C calls` and
  `  unresolved calls: U` with the same spec lines (capped at 10); a missing
  index is unchanged. Query commands `impact`, `deps`, `trace`, `changes`: JSON
  adds `unresolved: { calls, specs }`; text appends, only when calls > 0,
  `  note: U unresolved call(s) — the map may miss consumers via <up to 3 specs>[ and K more]; grep is the fallback`.
  When calls === 0 no line is appended, so a clean project's outputs stay
  byte-identical.
- **D10 — SKILL.md** gains the two new commands and the map's honesty rules
  (untracked/deleted blind spots, the `note:` fallback to grep) inside the
  existing budget. `docs/skills.md` describes the skill at the level the
  commands do not change — no edit there.

## Tasks

### Task 1: symbol call trace — core queries and the `trace` command (B)
- Source: user selection B (2026-12-15); design D5, D6
- Files: `skills/change-impact/scripts/lib/codemap-core.mjs`, `skills/change-impact/scripts/lib/codemap-core.test.mjs`, `skills/change-impact/scripts/codemap.mjs`, `skills/change-impact/scripts/codemap.mjs.test.mjs`
- Do:
  1. Core: add `callEdges(graph)` building the explicit sorted edge list from the
     records (a local call's targetFile is the caller file), then
     `traceCallers(graph, name, depth)` and `traceCallees(graph, name, depth)`
     with a visited set, the depth cap, and every same-name definition as a start.
  2. Core tests: two-hop callers across two files; callees stop at the depth cap;
     an a↔b call cycle terminates; a top-level call site appears at depth 1 and
     is not expanded; an unrelated symbol is untouched.
  3. CLI: parse `--direction` and `--depth` in the shared `parseArgs`;
     `trace <name>` renders text and `--json` per D6; usage lines updated;
     exit codes 0 / 1 (symbol not mapped) / 2 (bad depth, direction, flag).
  4. CLI tests over the existing `project()` fixture: `trace run` callees lists
     `app.mjs:3 -> helper (lib/util.mjs)`; `trace helper` callers depth 2 lists
     depth 1 `app.mjs:3 from run` and depth 2 `app.mjs:5 from (module top level)`;
     an unknown symbol exits 1; `--depth 0` and `--depth 99` exit 2.
- Verify (red): `node skills/change-impact/scripts/codemap.mjs trace helper` → exit 2, `unknown command — trace`.
- Verify: `node --test skills/change-impact/scripts/lib/codemap-core.test.mjs skills/change-impact/scripts/codemap.mjs.test.mjs` → exit 0.
- Commit: `feat(change-impact): codemap trace — multi-hop symbol callers and callees`

### Task 2: the pure unified-diff parser
- Source: user selection A (2026-12-15); design D1
- Files: `skills/change-impact/scripts/lib/codemap-diff.mjs`, `skills/change-impact/scripts/lib/codemap-diff.test.mjs`
- Do:
  1. Create the pure module with the JSDoc header (contract, consumers, blind
     spots): `parseUnifiedDiff(text) → { files, skipped }`.
  2. Parse `---`/`+++` path lines (`a/`/`b/` stripped, `/dev/null` → null) and
     hunk headers `@@ -a[,b] +c[,d] @@` (omitted count = 1); consume each hunk
     body by its old/new line counts so a removed line starting with `--` cannot
     be mistaken for a header; entries with no hunk leave `{ header }` in
     `skipped` keeping their `diff --git ...` line.
  3. Tests: a multi-hunk modification; an added file (`--- /dev/null`); a deleted
     file (`+++ /dev/null`); a deletion-only hunk `@@ -10,3 +9,0 @@`; omitted
     counts; binary/mode-only entries in `skipped` with the header intact; an
     empty diff → both arrays empty; a CRLF diff; a removed `--- x`-looking body
     line not misread as a header.
- Verify (red): `node --test skills/change-impact/scripts/lib/codemap-diff.test.mjs` → fails to load the missing module.
- Verify: `node --test skills/change-impact/scripts/lib/codemap-diff.test.mjs` → exit 0.
- Commit: `feat(change-impact): codemap-diff — the pure unified-diff parser`

### Task 3: diff ranges to touched symbols, callers and blast radius
- Source: user selection A (2026-12-15); design D2, D3
- Blocked by: Task 1, Task 2
- Files: `skills/change-impact/scripts/lib/codemap-core.mjs`, `skills/change-impact/scripts/lib/codemap-core.test.mjs`
- Do:
  1. Add `changesOf(graph, parsed)` per D3: mapped new-side ranges including the
     deletion probe; symbol interval matching on `{ line, end }`; flat symbols;
     one-hop callers via `callEdges`; merged `impactClosure` with min depth and
     the deterministic via tie rule; deleted and unmapped files as `mapped:
     false`; `skipped` passed through.
  2. Tests (inline fixtures plus hand-written diff text): a change inside one
     function touches only that function; a deletion-only hunk inside a function
     still attributes it; a change between symbols touches no symbol but keeps
     the file; a deleted file is listed unmapped with an empty impact; an
     unmapped extension is listed unmapped; the merged closure of two roots
     takes the min depth and carries the matching via; callers carry call-site
     file and line; a skipped binary header survives.
- Verify (red): `node --test skills/change-impact/scripts/lib/codemap-core.test.mjs` → fails on the new `changesOf` import before it exists.
- Verify: `node --test skills/change-impact/scripts/lib/codemap-core.test.mjs` → exit 0.
- Commit: `feat(change-impact): codemap changesOf — diff ranges to symbols and blast radius`

### Task 4: the git diff reader in the fs layer
- Source: user selection A (2026-12-15); design D7
- Files: `skills/change-impact/scripts/lib/codemap-fs.mjs`, `skills/change-impact/scripts/lib/codemap-fs.test.mjs`
- Do:
  1. Add and export `readGitDiff(projectDir, base = "HEAD")` per D7; on non-zero
     status throw an `Error` carrying git's first stderr line.
  2. Tests over temp dirs with real git: a modified committed file yields a diff
     with its hunk; `--base` of the first commit returns the diff; a non-repo
     directory throws with git's message; a project that is a subdirectory of
     the repo yields project-relative paths (`--relative`).
- Verify (red): `node --test skills/change-impact/scripts/lib/codemap-fs.test.mjs` → fails on the missing `readGitDiff` export.
- Verify: `node --test skills/change-impact/scripts/lib/codemap-fs.test.mjs` → exit 0.
- Commit: `feat(change-impact): codemap-fs reads the git diff against a base ref`

### Task 5: the `changes` command
- Source: user selection A (2026-12-15); design D1, D3, D4
- Blocked by: Task 3, Task 4
- Files: `skills/change-impact/scripts/codemap.mjs`, `skills/change-impact/scripts/codemap.mjs.test.mjs`
- Do:
  1. Parse `--base` in the shared `parseArgs` (value required, leading `-`
     refused as usage error); update the usage lines; add `changes` to the
     command switch.
  2. `cmdChanges`: `ensureFreshIndex` → `readGitDiff` → `parseUnifiedDiff` →
     `changesOf`; text and JSON per D4 and D3; git failures exit 1 with the
     message; empty diff prints `changes of <base>: no changes` and exits 0.
  3. CLI tests over a temp git project (git init, baseline commit, then edit a
     function): `changes` names the edited symbol at its line, its call site and
     the importer file in the bounded closure; a deleted file appears unmapped;
     `--base` of the first commit reports the change; `--json` carries command,
     files, symbols, callers, impact; a non-git directory exits 1; `--base`
     without a value exits 2.
- Verify (red): `node skills/change-impact/scripts/codemap.mjs changes` → exit 2, `unknown command — changes`.
- Verify: `node --test skills/change-impact/scripts/codemap.mjs.test.mjs` → exit 0.
- Commit: `feat(change-impact): codemap changes — the diff mapped to symbols and blast radius`

### Task 6: unresolved detail and coverage in the core and the build summary
- Source: user selection D (2026-12-15); design D8
- Files: `skills/change-impact/scripts/lib/codemap-core.mjs`, `skills/change-impact/scripts/lib/codemap-core.test.mjs`, `skills/change-impact/scripts/lib/codemap-fs.mjs`, `skills/change-impact/scripts/lib/codemap-fs.test.mjs`
- Do:
  1. `buildGraph` accumulates `{ spec, calls, files }` per unresolved spec while
     counting and returns `unresolvedDetail` sorted by spec with sorted unique
     files; `unresolved` stays a number equal to the sum of `calls`.
  2. Add pure `coverageOf(graph)` per D8 (files, byLang js/py/rs, symbols, calls,
     unresolved, specs).
  3. `buildIndex` summary carries `unresolvedDetail`; existing summary fields
     keep their shape and values.
  4. Tests: two unresolved specs from two files → grouped counters match and the
     number equals the sum; zero unresolved → `unresolvedDetail` is `[]`;
     `coverageOf` counts match the fixture corpus; the fs test asserts the
     summary carries the sorted detail.
- Verify (red): `node --test skills/change-impact/scripts/lib/codemap-core.test.mjs` → fails on the new `unresolvedDetail` assertion.
- Verify: `node --test skills/change-impact/scripts/lib/codemap-core.test.mjs skills/change-impact/scripts/lib/codemap-fs.test.mjs` → exit 0.
- Commit: `feat(change-impact): codemap coverage — unresolved detail and graph summary`

### Task 7: coverage in the CLI — build, status and the query caveat
- Source: user selection D (2026-12-15); design D9
- Blocked by: Task 6
- Files: `skills/change-impact/scripts/codemap.mjs`, `skills/change-impact/scripts/codemap.mjs.test.mjs`
- Do:
  1. `build`: text prints up to 10 spec lines after `unresolved calls: N` (with
     `... and K more (see --json)` when capped); JSON adds `unresolvedDetail`.
  2. `status`: when the index exists compute `coverageOf(toGraph(index))`; JSON
     adds `coverage` and text adds the coverage and unresolved lines; a missing
     index output is unchanged.
  3. Query commands `impact`, `deps`, `trace`, `changes`: JSON adds
     `unresolved: { calls, specs }`; text renderers append the `note:` line only
     when calls > 0, naming up to 3 specs.
  4. Tests: a temp project importing `node:fs` → build text names the spec and
     JSON carries the detail; `status --json` coverage counts match;
     `impact --json` carries `unresolved.calls > 0` and its text carries `note:`;
     a clean project (no external imports) prints no `note:` and reports
     `unresolved: { calls: 0, specs: [] }`.
- Verify (red): `node --test skills/change-impact/scripts/codemap.mjs.test.mjs` → fails on the new coverage assertions before the CLI renders them.
- Verify: `node --test skills/change-impact/scripts/codemap.mjs.test.mjs` → exit 0.
- Commit: `feat(change-impact): codemap build/status/queries surface coverage honestly`

### Task 8: the skill speaks the new commands
- Source: user selections A, B, D (2026-12-15); design D10
- Files: `skills/change-impact/SKILL.md`
- Do:
  1. In the map paragraph, name the after-edit alignment helper
     `changes [--base <ref>]` (diff → touched symbols, their call sites, blast
     radius) and `trace <name>` (multi-hop callers/callees, default callers,
     depth 3).
  2. State the blind spots in the skill's own voice: untracked files and deleted
     files are not symbol-mapped (deleted files are listed unmapped); a `note:`
     about unresolved calls means the map may miss consumers — grep is the
     fallback.
  3. Keep the file within 220 lines / 13 KiB.
- Verify: `node scripts/skill-size.mjs` → exit 0.
- Commit: `docs(change-impact): codemap changes, trace and the coverage caveat`

### Task 9: mirrors and the full suite
- Source: constraint 8; the mirror precedent of the codemap v2 plan
- Files: `roles/dev/skills/change-impact/**`
- Do:
  1. Confirm `skills/` is committed and clean — the WIP guard refuses `--fix`
     otherwise.
  2. Run `node scripts/compliance.mjs --fix` to rebuild the derived dev role
     mirror.
- Verify: `npm test` → exit 0, no previously-passing test regressed; `node scripts/compliance.mjs` → exit 0.
- Commit: `chore(compliance): the dev role mirror carries the codemap v3 scripts`

## Revert

Undos in reverse execution order:
- Task 9: revert the chore commit · Task 8: revert the SKILL.md commit · Tasks
  7–1: revert the feature commits in reverse order (independent files, additive
  index untouched).
- After rollback: `npm test` → exit 0; `node skills/change-impact/scripts/codemap.mjs --help` lists the original seven commands.
