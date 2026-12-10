---
id: codemap-deterministic
children: []
status: approved
last-updated: 2026-12-08
---

# The code map — the deterministic half

- Date: 2026-12-08
- Status: approved — the user approved the plan-mode proposal of 2026-12-08 (the
  deterministic half only; the semantic layer waits for the A/B proof that topology
  alone discriminates).
- Specs: the user's idea of 2026-12-08 — a code map with a full dependency graph of
  functions and classes, scoped in the conversation: the graph is deterministic and
  regenerable from sources; per-symbol prose descriptions are a separate, later plan.
- Repository: buga-man/specialist
- Branch: feat/codemap
- Execution: serial, single session
- Ambiguity: none blocking — D1–D8 below record the decisions.
- Green: `npm test` is green from Task 6 on (the mirrors lag their sources before
  that); every task's own tests are green at its commit.
- Review input: none yet.

## Source of record

The plan-mode proposal of 2026-12-08, approved by the user: a zero-dependency
generator of a file/symbol dependency graph, a digest-stamped derived artifact, and
query commands whose primary consumer is change-impact ("what breaks when X
changes"). The map lives in the consuming skill, not in codestyle: rules and
orientation have different staleness models.

## Constraints

1. Zero npm dependencies (CODESTYLE §2); the parser is heuristic — a masking pass,
   not an AST.
2. Skill scripts cannot import repo-level `scripts/` — role bundles are skills-only.
   The import parser is an attributed adaptation of `extractImports`
   (`scripts/check-extensions.mjs`).
3. No cross-role wiring: arch-review (architect) cannot call a change-impact (dev)
   script inside a role bundle.
4. CRLF-safe digests; unicode identifiers (Cyrillic) must parse — no `\b`/`\w`
   ASCII assumptions.
5. The derived artifact is untracked and never regenerated from its previous
   version (CODESTYLE §9) — every build re-reads the sources.
6. SKILL.md budget: ≤ 220 lines / 13 KiB (CODESTYLE §10).
7. Node 22 compatibility: `node --test` runs with explicit file paths, never
   positional directory arguments.

## Design

- **D1 — host: `skills/change-impact/`** (role dev). The map's primary consumer is
  change-impact; CODESTYLE §2 keeps a skill's CLI inside the consuming skill.
  Role plugins are skills-only, so wiring arch-review (architect) is deferred.
- **D2 — layering as kb-index**: pure no-I/O core `lib/codemap-core.mjs`, file/git
  layer `lib/codemap-fs.mjs`, thin CLI `codemap.mjs`.
- **D3 — granularity v1**: file nodes plus a top-level symbol inventory (function /
  class / const-arrow, with line ranges). Edges: file→file by import (named, default,
  namespace, bare side-effect, type-only, re-export chains, dynamic `import()`,
  `require()`) and symbol→symbol calls — inside a file by body ranges, cross-file by
  imported-name resolution. Method calls (`obj.m()`) are not edges; a class is one
  symbol, its methods are not mapped.
- **D4 — artifact**: `<project>/.codemap/index.json`, untracked (a `.codemap/` line
  in the root `.gitignore` plus a self-`.gitignore` inside the directory, as
  `.kbindex/` does). `CODEMAP_SHAPE_VERSION = 1` rides the config fingerprint — a
  bump forces a full rebuild. Hashes are sha1 over CRLF-normalized text (the kb-core
  `computeHash` approach); freshness is digest-only — no git, no mtime trust. The
  stat gate (mtime + bytes) only decides *whether to rehash*, never freshness by
  itself. No timestamps in the JSON: two builds of an untouched tree are
  byte-identical.
- **D5 — config**: an optional `.codemap.json` at the project root
  (`roots` / `include` / `exclude`), modeled on the kb-index `readConfig`. Default:
  the whole worktree minus `node_modules`, `.git`, `.codemap`, `dist`, `build`;
  extensions `.mjs`, `.ts`, `.js`.
- **D6 — CLI**: `build | status | impact <path> | deps <path> | callers <name> |
  cycles | clean` with `[--project <dir>] [--json]`; the kb.mjs conventions —
  hand-rolled `parseArgs`, exit 0 / 2 usage / 1 runtime, UTF-8 buffer output, one
  data object rendered to text and JSON. Query commands auto-build when the index is
  missing or stale. No Stop-gate for freshness: auto-build is cheaper than
  enforcement.
- **D7 — the npm test chain is unchanged**: the map is a target-side tool, not a
  self-audit; its tests are colocated and discovered by plain `node --test`.
- **D8 — unicode**: identifiers match by unicode classes, never `\b`/`\w`; the
  fixture corpus carries a Cyrillic identifier end to end.

## Decisions taken by default

- No git dependency inside the tool: discovery walks the worktree, so untracked code
  is mapped too, and the fixture tests stay git-free.
- `status` always exits 0 — the verdict is the output (the kb `health` pattern);
  a query against an unknown path or name exits 1; bare help exits 2.
- Query commands auto-build when absent/stale, so a stale map can never be silently
  consumed; `status` exists for an explicit verdict.
- The path argument of `impact`/`deps` is accepted relative to cwd or to the project
  root and normalized to the index's posix keys.
- Masking blanks template-literal interpolations and leaves regex literals alone —
  calls inside templates are missed, regex bodies can produce at most keyword-shaped
  noise, and both are stated in the code header as known blind spots.

## Not adopted (and why)

- **The semantic layer** (per-node descriptions, load-bearing flags) — after the A/B
  proves topology alone discriminates on orientation tasks.
- **arch-review / refactor wiring** — blocked by the cross-role bundle constraint
  (D1); revisited with the semantic half (a shared skill, or a script mirror akin to
  REAL_MIRRORS).
- **A Stop-gate for freshness** — auto-build covers the need; revisit only if a stale
  map misleads in practice.
- **Rendered markdown maps, method-level call edges, TS type-only symbol resolution,
  git change-date fields, cycle classification** (plain listing only), ranking by
  freshness — freshness is not relevance.
- **Language packs beyond JS/TS** — the not-adopted boundary on framework packs
  holds; other stacks fall back to grep inside the skill.
  (Superseded 2026-12-10: Python and Rust are mapped in v2 — see
  `docs/plans/2026-12-10-codemap-python-rust.md`. The framework-pack boundary
  itself still holds: no framework, bundler, or build-graph knowledge.)

## Review focus (for qa and arch-review; the gate ignores this)

- The masking pass and its stated blind spots — are the assumptions honest in the
  code header?
- The cycle finder: self-loops, SCC > 1, deterministic listing order.
- The re-export chain resolution loop and its cycle guard.
- Fixture-key independence: the answer key is never derived from the code under test.

## Tasks

### Task 1: the pure core — parse and graph
- Done: 51475bc (amended by d10f8c8 — the header now states both dropped-call
  classes explicitly; the mirror followed at 5f10f48)
- Source: [design §D2, §D3]
- Files: `skills/change-impact/scripts/lib/codemap-core.mjs`,
  `skills/change-impact/scripts/lib/codemap-core.test.mjs`
- Do:
  1. The masking pass: strings, templates, and comments blanked at a 1:1 length so
     line numbers survive; all structural scans run on the masked text.
  2. `parseFile(source, posixPath)` — exports (including `default`, local lists,
     re-exports, TS types), imports (static / named / namespace / bare / type-only /
     dynamic / require, specifiers read from the original text), top-level symbols
     with line ranges, calls with keyword and method-call exclusion and constructor
     calls kept.
  3. `buildGraph(records, knownFiles)` — specifier resolution against the known-file
     set with extension probing, re-export chain following with a cycle guard,
     cross-file call resolution.
  4. The queries: `impactClosure` and `depsClosure` (with depth), `callersOf`,
     `findCycles` (self-loops and SCC > 1, deterministic order).
- Verify (red): `node --test skills/change-impact/scripts/lib/codemap-core.test.mjs`
  → MODULE_NOT_FOUND.
- Verify: the same command → exit 0 (inline-string fixtures: re-export, default,
  dynamic, type-only, method-call exclusion, Cyrillic call and construct, keyword
  blacklist, CRLF source).
- Commit: `feat(change-impact): the codemap core — parse, graph, closures`

### Task 2: the file layer — discovery, digest freshness, index
- Done: 34840d3
- Source: [design §D4, §D5]
- Files: `skills/change-impact/scripts/lib/codemap-fs.mjs`,
  `skills/change-impact/scripts/lib/codemap-fs.test.mjs`, `.gitignore`
- Do:
  1. Discovery walk (posix rel paths, sorted; skips `node_modules`, `.git`,
     `.codemap`, `dist`, `build` and config excludes; extensions per D5); the
     `.codemap.json` config read and validated.
  2. sha1 over CRLF-normalized text; the stat gate reuses unchanged records without
     rehashing; removed files leave the index.
  3. `buildIndex` (compact JSON, the self-`.gitignore` inside `.codemap/`, the
     config fingerprint), `compareIndex` → `{state: fresh|stale|missing, changed,
     added, missing}`, `ensureFreshIndex` for the query commands, `cleanIndex`; the
     root `.gitignore` gains `.codemap/`.
- Verify (red): `node --test skills/change-impact/scripts/lib/codemap-fs.test.mjs`
  → MODULE_NOT_FOUND.
- Verify: the same command → exit 0 (a temp corpus: build → fresh; an edit → stale
  naming the changed file; rebuild → fresh; two builds of an untouched tree are
  byte-identical; the self-`.gitignore` exists; excludes honored).
- Commit: `feat(change-impact): the codemap file layer — discovery, digests, freshness`

### Task 3: the CLI — seven commands
- Done: 4424d7f
- Source: [design §D6]
- Files: `skills/change-impact/scripts/codemap.mjs`,
  `skills/change-impact/scripts/codemap.mjs.test.mjs`
- Do: the seven commands with `[--project <dir>] [--json]`; `parseArgs` per the
  kb.mjs pattern; exit codes; UTF-8 buffer output; one data object per command
  rendered to text and JSON; query commands auto-build; path arguments normalized to
  the index keys.
- Verify (red): `node skills/change-impact/scripts/codemap.mjs` (bare) → exit 2.
- Verify: `node --test skills/change-impact/scripts/codemap.mjs.test.mjs` → exit 0
  (a temp project: build, status, impact, deps, callers, cycles — text and JSON; the
  first query auto-builds; an unknown symbol exits 1; bare help exits 2).
- Commit: `feat(change-impact): the codemap CLI — impact, deps, callers, cycles`

### Task 4: the fixture corpus and the answer key
- Done: 7f6ab9d (the key corrected mid-task: the orphan closure is transitive —
  three nodes, not two)
- Source: [design §D8; the kb-fixture pattern]
- Files: `skills/change-impact/scripts/lib/codemap-fixture.mjs`,
  `skills/change-impact/scripts/lib/codemap-fixture.test.mjs`
- Do: a deterministic mini-project — a barrel re-export chain, a default export, a
  namespace import, a dynamic import, a class with a Cyrillic name constructed
  cross-file, a CRLF file, an a↔b import cycle, a type-only `.ts` import, an
  external `node:` import, a test file as a consumer, an orphan module — plus a
  hand-written answer key (imports per file, the cycle list, the impact closure of
  the util module, callers of the barrel-exported helper resolving through the
  barrel to the defining file) never derived from the code under test. The test
  asserts the built graph against the key and re-asserts byte-identical rebuilds.
- Verify: `node --test skills/change-impact/scripts/lib/codemap-fixture.test.mjs`
  → exit 0; the key discriminates (a mutated expectation goes red).
- Commit: `test(change-impact): the codemap fixture corpus holds the answer key`

### Task 5: the skill speaks the map
- Done: a5ecdee
- Source: [design §D1]
- Files: `skills/change-impact/SKILL.md`
- Do: in the Code question of the before-pass — query the map (`impact` for reverse
  dependencies, `deps` and `callers` for the forward picture) as the proof of
  "imports and call sites"; fall back to grep when the target repo has no JS/TS or
  the tool reports nothing to map; one line stating the map is derived, auto-rebuilt,
  and never edited.
- Verify: `node scripts/skill-size.mjs` → exit 0;
  `git grep -c "codemap" skills/change-impact/SKILL.md` → ≥ 1.
- Commit: `docs(change-impact): the code map backs the Code question`

### Task 6: mirrors and the suite
- Done: 92c85d3
- Source: [design §D7]
- Files: `docs/skill-index.md`, `roles/**`
- Do: from a clean tree, `node scripts/compliance.mjs --fix`; check the diff mirrors
  the new scripts into `roles/dev/skills/change-impact/`.
- Verify: `node scripts/compliance.mjs` → exit 0; `npm test` → exit 0.
- Commit: `chore(compliance): the mirrors carry the codemap scripts`

### Task 7: dogfood on this repository
- Done: no commit — verified at 5f10f48: `impact hooks/lib/hook-kit.mjs` names
  all 22 grep importers at depth 1 plus 7 transitive files at depth 2;
  `cycles` → none; `callers extractImports` → the definition and the one
  grep-visible call site.
- Source: [design §D6]
- No commit: a verification pass; the `.codemap/` artifact stays untracked.
- Do: build the map over this repo; `impact hooks/lib/hook-kit.mjs` cross-checked
  against a grep of the importers; `cycles` compared against the known import shape;
  `callers` of a lib function cross-checked the same way.
- Verify: the cross-checks agree with grep; `git status --porcelain` shows no
  tracked changes.
- Interfaces: feeds Acceptance items 3–4.

### Task 8: full suite green
- Done: no commit — verified at 5f10f48: `npm test` exit 0 (1067 pass — 989 on
  944a120 plus 78 new, the 39 new tests doubled by the dev-role mirror),
  check-extensions, skill-size and compliance green; `git status --porcelain`
  carries only the pre-existing untracked `docs/decisions/` (the `.codemap/`
  artifact ignored at both levels).
- Source: [design §D7]
- No commit: the suite is the verification.
- Do: `npm test` — `node --test`, then `check-extensions`, `skill-size`,
  `compliance`.
- Verify: exit 0.

## Acceptance

1. Every new test file is green under `node --test` (explicit file paths — node 22
   safe).
2. Determinism: two rebuilds over an untouched tree produce a byte-identical
   `index.json`.
3. Dogfood: `impact hooks/lib/hook-kit.mjs` agrees with grep; `cycles` matches the
   known import shape of this repo.
4. `npm test` exit 0; `compliance.mjs` green from a clean tree; `skill-size.mjs`
   green.
5. The map never enters git: `.codemap/` ignored at both levels;
   `git status --porcelain` clean after a build.

## Revert

Each task reverts by its commit; Task 6's mirror regeneration repeats after any
source fix. The `.codemap/` artifact is disposable — `codemap.mjs clean` or a
directory delete; shape 1 has no migration concerns. Dropping the branch leaves the
repo at the 0.51.0 behavior.
