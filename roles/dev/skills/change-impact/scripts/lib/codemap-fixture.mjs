/**
 * The codemap fixture corpus and its hand-written answer key — the kb-fixture
 * pattern: a deterministic messy mini-project plus expectations that are never
 * derived from the code under test.
 *
 * The corpus exercises, end to end: a barrel re-export chain (named + star),
 * a default import, a namespace import, a dynamic import, a type-only .ts
 * import with extension probing, a Cyrillic class constructed cross-file, a
 * CRLF file, an a↔b import cycle, an external `node:` import (the one honest
 * unresolved call), a test file as a consumer, and an orphan module — plus,
 * since v2: a Python package (a package-anchor `__init__`, absolute and
 * relative imports, a from-package import that lands on a submodule, a
 * Cyrillic def called cross-file) and a two-file Rust crate (`mod` tree, a
 * `use crate::` edge, a `pub use` re-export, and the idiomatic lib↔module
 * cycle).
 *
 * Doubles as a CLI printing the key as JSON:
 *   node lib/codemap-fixture.mjs
 * Consumers: codemap-fixture.test.mjs (acceptance), nobody else.
 * Fail-safe: buildCorpus throws when its target is unusable; the key is data.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const CORPUS = {
  "lib/util.mjs": [
    "export function helper(x) { return x + 1; }",
    "export const arrow = (y) => y * 2;",
    "function internalOnly() { return helper(0); }",
    "",
  ].join("\n"),
  // the CRLF file — a checkout with autocrlf must not break anything
  "lib/класы.mjs": "export class Калькулятор { }\r\n",
  "lib/defaults.mjs": "export default function base() { return 0; }\n",
  "lib/barrel.mjs": [
    'export { helper } from "./util.mjs";',
    'export * from "./defaults.mjs";',
    "",
  ].join("\n"),
  "lib/orphan.mjs": "export const lonely = 1;\n",
  "lib/lazy.mjs": "export const sleepy = () => 1;\n",
  "svc/a.mjs": [
    'import { bThing } from "./b.mjs";',
    "export const aThing = () => bThing();",
    "",
  ].join("\n"),
  "svc/b.mjs": [
    'import { aThing } from "./a.mjs";',
    "export function bThing() { return aThing(); }",
    "",
  ].join("\n"),
  "svc/types.ts": "export type Shape = { size: number };\n",
  "svc/сервис.ts": [
    'import type { Shape } from "./types";',
    'import { arrow } from "../lib/util.mjs";',
    "export const area = (s: Shape): number => arrow(s.size);",
    "",
  ].join("\n"),
  "app/main.mjs": [
    'import { helper } from "../lib/barrel.mjs";',
    'import { Калькулятор } from "../lib/класы.mjs";',
    'import Base from "../lib/defaults.mjs";',
    'import * as ns from "../lib/orphan.mjs";',
    'import { readFileSync } from "node:fs";',
    "",
    "export function boot() {",
    "  const box = new Калькулятор();",
    "  const b = new Base();",
    '  readFileSync("x");',
    "  helper(2);",
    "  return b;",
    "}",
    "",
    "export async function lazy() {",
    '  return import("../lib/lazy.mjs");',
    "}",
    "",
  ].join("\n"),
  "tests/main.test.mjs": [
    'import { boot } from "../app/main.mjs";',
    "boot();",
    "",
  ].join("\n"),
  "py_pkg/__init__.py": [
    "from . import mod",
    "from .core import CORE",
    "",
  ].join("\n"),
  "py_pkg/core.py": [
    "LIMIT = 5",
    "",
    "def ядро(x):",
    "    return x * LIMIT",
    "",
  ].join("\n"),
  "py_pkg/mod.py": [
    "from .core import ядро",
    "",
    "def run(x):",
    "    return ядро(x) + 1",
    "",
  ].join("\n"),
  "app_py/main.py": [
    "import os",
    "from py_pkg.core import ядро",
    "from py_pkg import mod",
    "",
    "def boot():",
    "    return ядро(os.getpid()) + mod.run(0)",
    "",
  ].join("\n"),
  "rs_src/lib.rs": [
    "mod util;",
    "use crate::util::util_fn;",
    "pub use crate::util::mk as make;",
    "",
    "pub(crate) fn hidden() -> u32 { 0 }",
    "",
    "pub fn boot() -> u32 {",
    "    util_fn()",
    "}",
    "",
  ].join("\n"),
  "rs_src/util.rs": [
    "use crate::hidden;",
    "",
    "pub fn util_fn() -> u32 { hidden() }",
    "",
    "pub fn mk(x: u32) -> u32 { x }",
    "",
  ].join("\n"),
};

/** Plant the corpus into a directory (created if needed). */
export function buildCorpus(dir) {
  for (const [rel, text] of Object.entries(CORPUS)) {
    const abs = join(dir, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, text);
  }
  return { root: dir, files: Object.keys(CORPUS).sort() };
}

/** The hand-written answer key — never derived from the code under test. */
export function answerKey() {
  return {
    files: 18,
    unresolved: 1, // the node:fs call in boot
    mainImportResolutions: [
      "lib/barrel.mjs",
      "lib/класы.mjs",
      "lib/defaults.mjs",
      "lib/orphan.mjs",
      null, // node:fs
      "lib/lazy.mjs",
    ],
    starTarget: "lib/defaults.mjs",
    barrelHelperCall: { from: "boot", to: "helper", file: "lib/util.mjs", line: 11 },
    defaultConstruct: { from: "boot", to: "base", file: "lib/defaults.mjs", line: 9 },
    cyrillicConstruct: { from: "boot", to: "Калькулятор", file: "lib/класы.mjs", line: 8 },
    typeOnlyResolution: "svc/types.ts",
    utilImpactDepths: {
      "lib/util.mjs": 0,
      "lib/barrel.mjs": 1,
      "svc/сервис.ts": 1,
      "app/main.mjs": 2,
      "tests/main.test.mjs": 3,
    },
    utilImpactVias: {
      "app/main.mjs": ["helper"],
      "tests/main.test.mjs": ["boot"],
    },
    orphanImpactItems: 3, // root + app/main.mjs + its consumer tests/main.test.mjs
    orphanImpactVia: ["* as ns"],
    orphanImpactSecondVia: ["boot"],
    // rust joins the python cycle here; sorted by the joined cycle string
    cycles: [["rs_src/lib.rs", "rs_src/util.rs"], ["svc/a.mjs", "svc/b.mjs"]],
    helperCallers: {
      name: "helper",
      definedIn: [{ file: "lib/util.mjs", kind: "function", line: 1, exported: true }],
      calls: [
        { file: "app/main.mjs", from: "boot", line: 11 },
        { file: "lib/util.mjs", from: "internalOnly", line: 3 },
      ],
    },
    python: {
      // every consumer sits one edge away: __init__, mod.py, and app_py/main.py
      // all import core directly; depth 2 re-lists main.py (via __init__) and
      // __init__ (via mod.py) — the closure re-lists paths across depths
      coreImpactPaths: ["py_pkg/core.py", "app_py/main.py", "py_pkg/__init__.py", "py_pkg/mod.py", "app_py/main.py", "py_pkg/__init__.py"],
      coreImpactVias: {
        "app_py/main.py": ["ядро"],
        "py_pkg/__init__.py": ["CORE"],
        "py_pkg/mod.py": ["ядро"],
      },
      // `from . import mod` inside the package __init__ lands on the submodule
      selfAnchorResolution: "py_pkg/mod.py",
      absoluteCoreResolution: "py_pkg/core.py",
      packageImportResolution: "py_pkg/__init__.py",
      cyrillicCallers: {
        name: "ядро",
        definedIn: [{ file: "py_pkg/core.py", kind: "function", line: 3, exported: true }],
        calls: [
          { file: "app_py/main.py", from: "boot", line: 6 },
          { file: "py_pkg/mod.py", from: "run", line: 4 },
        ],
      },
    },
    rust: {
      // lib.rs imports util.rs three times — mod edge, use edge, and the
      // `pub use` re-export edge — one closure entry per import; the fifth
      // item is util.rs itself re-listed at depth 2 (its `use crate::hidden`)
      utilImpactItems: 5,
      utilImpactVias: ["mod util", "crate::util::util_fn", "crate::util::mk as make", "crate::hidden"],
      bootCall: { from: "boot", to: "util_fn", file: "rs_src/util.rs", line: 8 },
      hiddenCall: { from: "util_fn", to: "hidden", file: "rs_src/lib.rs", line: 3 },
      makeReexportFrom: "rs_src/util.rs",
      modResolution: "rs_src/util.rs",
    },
  };
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  process.stdout.write(Buffer.from(JSON.stringify(answerKey(), null, 2) + "\n", "utf8"));
}
