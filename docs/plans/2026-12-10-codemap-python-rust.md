---
status: approved
---

# codemap v2 — Python and Rust parsers

Date: 2026-12-10 · Supersedes the "Language packs beyond JS/TS — not adopted"
record in `2026-12-08-codemap-deterministic.md` (a pointer now sits next to
that entry). The framework-pack boundary itself still holds: the map learns
two languages, not any framework, bundler, or build graph.

## Why

The deterministic code map answers the Code question of `change-impact` only
for `.mjs/.ts/.js`; every Python or Rust repo fell back to grep. The graph
queries (impact / deps / callers / cycles) are already language-agnostic —
only the parse and resolution layer is JS-shaped. v2 adds Python (`.py`) and
Rust (`.rs`) behind the same record contract, and splits the over-budget core
(731 lines, past the CODESTYLE §10 advisory cap) into per-language modules —
every file back under 500 lines.

## Design

- **P1 — the record contract holds.** A parsed file is still
  `{ path, exports, imports, symbols, calls }`. The language is derived from
  the path extension at graph-build time; records carry no language field.
  The only record extension is an optional import `label` (shown by
  `displayNames` before its other branches) for the forms the via-names
  cannot express: Python `import a.b.c`, Rust `mod x;`, aliased module binds.
- **P2 — one parser per language, a shared text kernel.**
  `lib/codemap-text.mjs` holds the identifier regexes, line math, and brace
  depth; `lib/codemap-js.mjs` (extracted from core, logic unchanged),
  `lib/codemap-python.mjs`, and `lib/codemap-rust.mjs` each own their masking
  pass and grammar; `lib/codemap-core.mjs` dispatches by extension and keeps
  `buildGraph` + the queries. Import direction: text ← language modules ← core.
- **P3 — no shape bump.** The stored record shape is unchanged and resolution
  always re-runs fresh in `buildGraph`; the default include list feeds the
  config fingerprint, so existing indexes go stale and rebuild whole on the
  first touch. `CODEMAP_SHAPE_VERSION` stays 1.
- **P4 — `.pyi` parses, but is not in the default include.** A user may add
  it to `.codemap.json`; the dispatcher maps it to the Python parser.
- **P5 — Rust module tree is a buildGraph pre-pass.** The crate root is the
  shallowest known `lib.rs`, else `main.rs` (lib preferred — robust to
  `roots` configs). BFS over depth-0 `mod x;` declarations assigns module
  paths; `use` paths with `crate::/self::/super::` normalize against the
  current file's module path and resolve by longest-module-prefix walk, the
  tail becoming the export name. Bare first segments (2015-edition and
  external crates) stay unresolved, loudly counted.
- **P6 — Python resolution is relative-first.** Relative specs walk the
  dirname minus (level−1); absolute dotted specs resolve root-relative;
  candidates are `.py` and `/__init__.py`; `import a.b.c` walks deepest-first
  upward to the first module that exists; `from pkg import x` tries the
  export lookup first, then the submodule fallback (`pkg/x.py`).

## Grammar scope and blind spots (stated, not hidden)

Python: `#` comments; single-line and triple-quoted strings (f-string
interpolations masked with the string — calls inside are invisible, the
parity of JS template literals); top-level `def`/`async def`/`class`/plain
assignments are symbols (indentation is the nesting test); `import` and
`from … import` (parenthesized, multi-line, `as`) are edges; `__future__`
is skipped; all top-level symbols are exports; method calls `obj.f()` are
invisible — the JS parity.

Rust: `//`, nested `/* */`, strings, raw strings `r"…"/r#"…"#/br#"…"#`,
char literals vs lifetimes; depth-0 `fn/struct/enum/trait/type/union/
const/static/macro_rules!` with `pub(…)` qualifiers; exports are the pub
items plus `pub use` re-exports (chains ride the existing
`resolveExportName`); `mod x;` is the file edge (`x.rs` / `x/mod.rs`);
`use` paths flatten nested braces, honor `as` and `{self}`, globs become
namespace records. Qualified calls `a::b()` and method calls are invisible;
inline `mod x { }` trees are not walked; one crate per project (no
workspaces); `foo::<T>(…)` turbofish and generics miss like TS generics.

Rust cycle reading: `lib.rs → mod a; → a.rs → use crate::…` is idiomatic
Rust and `findCycles` reports it honestly; the SKILL.md nuance says so.

## Tasks

### Task 1: the plan doc and the supersede pointer
- Done: 5c789ef
- Files: `docs/plans/2026-12-10-codemap-python-rust.md`,
  `docs/plans/2026-12-08-codemap-deterministic.md` (pointer only)

### Task 2: the text kernel and the JS extraction
- Done: 459809d (amended in place — the newline-preceder line fix and the
  bodyRange move to the kernel happened before the commit, not after)
- Files: `skills/change-impact/scripts/lib/codemap-text.mjs`,
  `skills/change-impact/scripts/lib/codemap-js.mjs`,
  `skills/change-impact/scripts/lib/codemap-core.mjs` (dispatch + queries only)
- The JS module is a verbatim move of the parser half; tests that imported
  `resolveSpecifier` from core move to `codemap-js.mjs`.

### Task 3: the Python parser
- Done: 459809d
- Files: `skills/change-impact/scripts/lib/codemap-python.mjs`,
  `skills/change-impact/scripts/lib/codemap-python.test.mjs`
- Covers: masking, symbols, imports, exports, calls, resolution, a
  Cyrillic `def` (the D8 unicode requirement), an a↔b cycle.

### Task 4: the Rust parser
- Done: 459809d
- Files: `skills/change-impact/scripts/lib/codemap-rust.mjs`,
  `skills/change-impact/scripts/lib/codemap-rust.test.mjs`
- Covers: masking (raw strings, lifetimes, nested block comments), symbols
  and pub exports, use flattening, the module tree, crate/self/super
  resolution, `pub use` chains, bare-path unresolved counting.

### Task 5: fixture corpus, CLI texts, SKILL.md
- Done: 459809d
- Files: `skills/change-impact/scripts/lib/codemap-fixture.mjs` (+ answer key),
  `skills/change-impact/scripts/codemap.mjs`,
  `skills/change-impact/scripts/codemap.mjs.test.mjs`,
  `skills/change-impact/SKILL.md`,
  `skills/change-impact/scripts/lib/codemap-core.test.mjs` (dispatch),
  `skills/change-impact/scripts/lib/codemap-fixture.test.mjs`
- The corpus gains a Python package (absolute + relative imports, a cycle)
  and a Rust crate (`mod` tree, `use crate::/super::`, a `pub use`, a cycle);
  the key is extended by hand, never derived from the corpus.

### Task 6: release mechanics
- Files: CHANGELOG.md, the five manifests via `scripts/version.mjs set
  0.61.0`, the derived mirrors via `node scripts/compliance.mjs --fix` from
  a clean tree.
