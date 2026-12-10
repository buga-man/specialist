/**
 * Unit tests for the Python parser and resolver.
 * Run: node --test skills/change-impact/scripts/lib/codemap-python.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePythonFile, resolvePythonModule, pythonNameFallback } from "./codemap-python.mjs";
import { parseFile, buildGraph, findCycles } from "./codemap-core.mjs";

test("masking hides calls inside strings, comments and docstrings", () => {
  const rec = parsePythonFile([
    "def real():",
    "    return 1",
    "# fake() in a comment",
    's = "fake(1) + real(2)"',
    "doc = '''",
    "fake(3) real(4)",
    "'''",
    "def user():",
    "    return real()",
    "",
  ].join("\n"), "a.py");
  const names = rec.calls.map((c) => c.to);
  assert.deepEqual(names, ["real"]); // only the genuine call survives
});

test("top-level symbols: def, class and assignment; indented defs are skipped", () => {
  const rec = parsePythonFile([
    "CONST = 5",
    "typed: int = 7",
    "async def fetch(url):",
    "    async def inner():",
    "        pass",
    "    return url",
    "",
    "class Widget:",
    "    def method(self):",
    "        return 1",
    "",
  ].join("\n"), "a.py");
  const names = rec.symbols.map((s) => s.name);
  assert.deepEqual(names, ["CONST", "typed", "fetch", "Widget"]);
  assert.deepEqual(rec.symbols.map((s) => s.kind), ["const", "const", "function", "class"]);
  const fetch = rec.symbols.find((s) => s.name === "fetch");
  assert.equal(fetch.line, 3);
  assert.equal(fetch.end, 6); // the indented body, not the class below
});

test("assignment guards: augmented, walrus and comparison are not symbols", () => {
  const rec = parsePythonFile([
    "x += 1",
    "y := 2",
    "z == 3",
    "ok = 4",
    "",
  ].join("\n"), "a.py");
  assert.deepEqual(rec.symbols.map((s) => s.name), ["ok"]);
});

test("imports: absolute, plain module, alias, parenthesized and __future__ skipped", () => {
  const rec = parsePythonFile([
    "import os",
    "import a.b.c as abc",
    "from __future__ import annotations",
    "from . import one, two as three",
    "from ..pkg.mod import (",
    "    alpha,",
    "    beta as gamma,",
    ")",
    "",
  ].join("\n"), "pkg/mod.py");
  const bySpec = new Map(rec.imports.map((im) => [im.spec, im]));
  assert.equal(bySpec.size, 4); // __future__ skipped
  assert.ok(bySpec.has("os") && bySpec.has("a.b.c"));
  const plain = bySpec.get("a.b.c");
  assert.equal(plain.label, "a.b.c as abc");
  assert.equal(plain.namespace, "abc");
  const rel = bySpec.get(".");
  assert.deepEqual(rel.names.map((n) => n.name), ["one", "two"]);
  assert.deepEqual(rel.names.map((n) => n.alias), [null, "three"]);
  const up = bySpec.get("..pkg.mod");
  assert.deepEqual(up.names.map((n) => n.name), ["alpha", "beta"]);
  assert.equal(up.names[1].alias, "gamma");
});

test("every top-level symbol is an export", () => {
  const rec = parsePythonFile("def f():\n    pass\n\nclass C:\n    pass\n\nX = 1\n", "a.py");
  assert.deepEqual(rec.exports.map((e) => [e.name, e.kind]), [["f", "function"], ["C", "class"], ["X", "const"]]);
  for (const e of rec.exports) assert.equal(e.local, e.name);
});

test("calls: local and imported bindings; declarations are not calls", () => {
  const rec = parsePythonFile([
    "from helper import make as m",
    "",
    "def build():",
    "    m(1)",
    "    helper_fn(2)",
    "    return make(3)", // `make` is bound as m — the bare name is m
    "",
    "class C:",
    "    pass",
    "",
  ].join("\n"), "a.py");
  const pairs = rec.calls.map((c) => [c.from, c.to, c.target.kind]);
  assert.deepEqual(pairs, [["build", "m", "import"]]);
});

test("method calls obj.f() are invisible, the JS parity", () => {
  const rec = parsePythonFile([
    "def go(box):",
    "    return box.open()",
    "",
  ].join("\n"), "a.py");
  assert.equal(rec.calls.length, 0);
});

test("resolution: .py wins over __init__.py, packages anchor, relative levels walk", () => {
  const known = new Set(["app.py", "app/__init__.py", "pkg/core.py", "pkg/inner/__init__.py", "pkg/inner/leaf.py"]);
  assert.equal(resolvePythonModule("m.py", "app", known, false), "app.py");
  assert.equal(resolvePythonModule("x/y.py", "pkg.core", known, false), "pkg/core.py");
  assert.equal(resolvePythonModule("pkg/mod.py", ".core", known, false), "pkg/core.py");
  assert.equal(resolvePythonModule("pkg/inner/leaf.py", "..core", known, false), "pkg/core.py");
  assert.equal(resolvePythonModule("pkg/inner/leaf.py", ".core", known, false), null);
  // plain `import a.b` walks up to the first module that exists
  assert.equal(resolvePythonModule("m.py", "pkg.core.missing", known, true), "pkg/core.py");
  assert.equal(resolvePythonModule("m.py", "pkg.core", known, false), "pkg/core.py");
});

test("src-layout absolute imports resolve through the documented suffix fallback", () => {
  const known = new Set(["src/a.py", "src/pkg/__init__.py", "src/pkg/sub.py", "src/pkg/sub/inner.py"]);
  // `from pkg.sub import …` resolves exactly, no walk-up
  assert.equal(resolvePythonModule("src/a.py", "pkg.sub", known, false), "src/pkg/sub.py");
  // plain `import pkg.sub` walks the same fallback
  assert.equal(resolvePythonModule("src/a.py", "pkg.sub", known, true), "src/pkg/sub.py");
  // a package `__init__` answers the bare package name
  assert.equal(resolvePythonModule("src/a.py", "pkg", known, false), "src/pkg/__init__.py");
  // root-relative still wins when it can hit
  const flat = new Set(["pkg/sub.py", "src/pkg/sub.py"]);
  assert.equal(resolvePythonModule("m.py", "pkg.sub", flat, false), "pkg/sub.py");
  // no path carries the candidate — a miss stays a miss
  assert.equal(resolvePythonModule("src/a.py", "pkg.gone", known, false), null);
});

test("suffix fallback ties: fewest extra leading segments wins, then lexicographic", () => {
  const depths = new Set(["a/b/pkg/sub.py", "lib/pkg/sub.py"]);
  assert.equal(resolvePythonModule("m.py", "pkg.sub", depths, false), "lib/pkg/sub.py");
  const equal = new Set(["bbb/pkg/sub.py", "aaa/pkg/sub.py"]);
  assert.equal(resolvePythonModule("m.py", "pkg.sub", equal, false), "aaa/pkg/sub.py");
});

test("buildGraph on a src-layout tree: an absolute from-import binds through the fallback", () => {
  const graph = buildGraph([
    parsePythonFile("from pkg.sub import make\n\n\ndef run():\n    return make()\n", "src/a.py"),
    parsePythonFile("def make():\n    return 1\n", "src/pkg/sub.py"),
  ]);
  assert.equal(graph.unresolved, 0);
  assert.deepEqual(graph.files["src/a.py"].calls, [
    { from: "run", to: "make", file: "src/pkg/sub.py", line: 5 },
  ]);
});

test("MODULE_RE is unicode-class (D8): an identifier glued to `import` is not an import", () => {
  const rec = parsePythonFile("данныеimport os\nimport sys\n", "a.py");
  assert.deepEqual(rec.imports.map((i) => i.spec), ["sys"]); // only the real statement
});

test("the name fallback only applies under packages", () => {
  const known = new Set(["mod.py", "pkg/__init__.py", "pkg/sub.py"]);
  assert.equal(pythonNameFallback("a.py", "mod", "nope", known), null);
  assert.equal(pythonNameFallback("a.py", "pkg", "sub", known), "pkg/sub.py");
  assert.equal(pythonNameFallback("a.py", "pkg", "missing", known), null);
});

test("dispatch: .py parses as python, the record shape is identical", () => {
  const rec = parseFile("def f():\n    return 1\n", "x.py");
  assert.equal(rec.path, "x.py");
  assert.deepEqual(rec.exports.map((e) => e.name), ["f"]);
});

test("buildGraph: a relative import cycle is reported, resolution lands on files", () => {
  const graph = buildGraph([
    parsePythonFile("from .b import b_fn\n\n\ndef a_fn():\n    return b_fn()\n", "cyc/a.py"),
    parsePythonFile("from .a import a_fn\n\n\ndef b_fn():\n    return a_fn()\n", "cyc/b.py"),
  ]);
  assert.equal(graph.unresolved, 0);
  const a = graph.files["cyc/a.py"];
  assert.deepEqual(a.calls, [{ from: "a_fn", to: "b_fn", file: "cyc/b.py", line: 5 }]);
  assert.deepEqual(findCycles(graph), [["cyc/a.py", "cyc/b.py"]]);
});

test("Cyrillic def and call resolve end to end (D8)", () => {
  const graph = buildGraph([
    parsePythonFile("def сборка(x):\n    return x\n", "пак/ядро.py"),
    parsePythonFile("from .ядро import сборка\n\n\ndef запуск():\n    return сборка(1)\n", "пак/главный.py"),
  ]);
  assert.equal(graph.unresolved, 0);
  assert.deepEqual(graph.files["пак/главный.py"].calls, [
    { from: "запуск", to: "сборка", file: "пак/ядро.py", line: 5 },
  ]);
});
