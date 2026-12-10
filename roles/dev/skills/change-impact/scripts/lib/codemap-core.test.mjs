/**
 * Tests for the codemap core: parse, graph, closures.
 * Run: node --test skills/change-impact/scripts/lib/codemap-core.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CODEMAP_SHAPE_VERSION,
  parseFile,
  buildGraph,
  impactClosure,
  depsClosure,
  callersOf,
  findCycles,
} from "./codemap-core.mjs";
import { parsePythonFile } from "./codemap-python.mjs";

test("shape version is a positive integer", () => {
  assert.equal(Number.isInteger(CODEMAP_SHAPE_VERSION), true);
  assert.ok(CODEMAP_SHAPE_VERSION >= 1);
});

test("masking hides calls inside strings, comments and templates", () => {
  const rec = parseFile([
    "function realCall() {}",
    "// fakeCall() in a comment",
    'const s = "strCall() in a string";',
    "const t = `tplCall() in a template ${nested()} keep`;",
    "realCall();",
  ].join("\n"), "a.mjs");
  const names = rec.calls.map((c) => c.to);
  assert.deepEqual(names, ["realCall"]);
});

test("exports: function, class, const arrow, default, type alias", () => {
  const rec = parseFile([
    "export function plain() {}",
    "export class Box {}",
    "export const run = async (x) => x;",
    "export const LIMIT = 5;",
    "export default function fallback() {}",
    "export type Alias = string;",
  ].join("\n"), "a.mjs");
  const byName = Object.fromEntries(rec.exports.map((e) => [e.name, e.kind]));
  assert.equal(byName.plain, "function");
  assert.equal(byName.Box, "class");
  assert.equal(byName.run, "function");
  assert.equal(byName.LIMIT, "const");
  assert.equal(byName.default, "function");
  assert.equal(byName.Alias, "type");
});

test("symbol ranges attribute calls to their enclosing function", () => {
  const rec = parseFile([
    "function inner() {}",
    "function outer() {",
    "  inner();",
    "}",
    "function topCall() {}",
    "topCall();",
  ].join("\n"), "a.mjs");
  assert.equal(rec.symbols.length, 3);
  assert.equal(rec.symbols[1].name, "outer");
  const inner = rec.calls.find((c) => c.to === "inner");
  const top = rec.calls.find((c) => c.to === "topCall");
  assert.equal(inner.from, "outer");
  assert.equal(top.from, null);
});

test("cross-file named import resolves through buildGraph", () => {
  const a = parseFile([
    'import { helper } from "./lib/b.mjs";',
    "export function run() {",
    "  return helper(1);",
    "}",
  ].join("\n"), "src/a.mjs");
  const b = parseFile("export function helper(x) { return x; }\n", "src/lib/b.mjs");
  const graph = buildGraph([a, b]);
  const call = graph.files["src/a.mjs"].calls.find((c) => c.from === "run");
  assert.deepEqual(call, { from: "run", to: "helper", file: "src/lib/b.mjs", line: 3 });
});

test("re-export chain resolves to the defining file", () => {
  const main = parseFile([
    'import { helper } from "./lib/barrel.mjs";',
    "helper();",
  ].join("\n"), "src/main.mjs");
  const barrel = parseFile('export { helper } from "./util.mjs";\n', "src/lib/barrel.mjs");
  const util = parseFile("export function helper() {}\n", "src/lib/util.mjs");
  const graph = buildGraph([main, barrel, util]);
  const call = graph.files["src/main.mjs"].calls[0];
  assert.equal(call.file, "src/lib/util.mjs");
  assert.equal(call.to, "helper");
});

test("default import and constructor call resolve", () => {
  const a = parseFile([
    'import Base from "./base.mjs";',
    "const box = new Base();",
  ].join("\n"), "a.mjs");
  const b = parseFile("export default class Base {}\n", "base.mjs");
  const graph = buildGraph([a, b]);
  const call = graph.files["a.mjs"].calls[0];
  // `to` names the defining symbol, not the import clause
  assert.equal(call.to, "Base");
  assert.equal(call.file, "base.mjs");
});

test("dynamic import produces a resolved file edge", () => {
  const rec = parseFile('export async function load() { return import("./lazy.mjs"); }\n', "a.mjs");
  const lazy = parseFile("export const x = 1;\n", "lazy.mjs");
  const graph = buildGraph([rec, lazy]);
  const im = graph.files["a.mjs"].imports.find((i) => i.kind === "dynamic");
  assert.equal(im.resolved, "lazy.mjs");
});

test("type-only import is an edge with its own kind", () => {
  const rec = parseFile([
    'import type { Shape } from "./shape.ts";',
    "export const s: Shape = { name: \"x\" };",
  ].join("\n"), "a.ts");
  const graph = buildGraph([rec, parseFile("export type Shape = { name: string };\n", "shape.ts")]);
  const im = graph.files["a.ts"].imports[0];
  assert.equal(im.kind, "type-only");
  assert.equal(im.resolved, "shape.ts");
});

test("Cyrillic identifiers parse end to end", () => {
  const calc = parseFile("export class Калькулятор { }\n", "класы.mjs");
  const app = parseFile([
    'import { Калькулятор } from "./класы.mjs";',
    "export function считать() {",
    "  return new Калькулятор();",
    "}",
  ].join("\n"), "приложение.mjs");
  const graph = buildGraph([calc, app]);
  const call = graph.files["приложение.mjs"].calls[0];
  assert.equal(call.to, "Калькулятор");
  assert.equal(call.file, "класы.mjs");
});

test("keywords are not calls; method calls are not edges", () => {
  const rec = parseFile([
    "function isOk() { return true; }",
    "if (isOk()) { obj.helper(); }",
    "switch (isOk()) { default: break; }",
  ].join("\n"), "a.mjs");
  const tos = rec.calls.map((c) => c.to);
  assert.ok(tos.includes("isOk"));
  assert.equal(tos.filter((t) => t === "isOk").length, 2);
  assert.equal(tos.includes("helper"), false);
  assert.equal(tos.includes("obj"), false);
});

test("CRLF source keeps line numbers", () => {
  const rec = parseFile("function one() {\r\n  return 1;\r\n}\r\none();\r\n", "a.mjs");
  assert.equal(rec.symbols[0].line, 1);
  assert.equal(rec.symbols[0].end, 3);
  assert.equal(rec.calls[0].line, 4);
});

test("extension probing resolves bare relative specifiers", () => {
  const a = parseFile('import { u } from "./u";\nu();\n', "src/a.mjs");
  const u = parseFile("export const u = () => 1;\n", "src/u.mjs");
  const graph = buildGraph([a, u]);
  assert.equal(graph.files["src/a.mjs"].imports[0].resolved, "src/u.mjs");
  assert.equal(graph.files["src/a.mjs"].calls[0].file, "src/u.mjs");
});

test("external specifiers stay unresolved and drop their calls honestly", () => {
  const rec = parseFile([
    'import { readFileSync } from "node:fs";',
    'import { gone } from "./missing.mjs";',
    "readFileSync('x');",
    "gone();",
  ].join("\n"), "a.mjs");
  const graph = buildGraph([rec]);
  const im = graph.files["a.mjs"].imports;
  assert.equal(im.find((i) => i.spec === "node:fs").resolved, null);
  assert.equal(im.find((i) => i.spec === "./missing.mjs").resolved, null);
  assert.equal(graph.files["a.mjs"].calls.length, 0);
  assert.equal(graph.unresolved, 2); // node:fs binding + missing file binding
});

test("impactClosure walks importers with depth and names", () => {
  const graph = buildGraph([
    parseFile("export const x = 1;\nexport const y = (v) => v;\n", "m/lib.mjs"),
    parseFile('import { x } from "./lib.mjs";\nexport const mid = x;\n', "m/mid.mjs"),
    parseFile('import { mid } from "./mid.mjs";\nconsole.log(mid);\n', "m/top.mjs"),
  ]);
  const impact = impactClosure(graph, "m/lib.mjs");
  const byPath = Object.fromEntries(impact.items.map((i) => [i.path, i]));
  assert.equal(byPath["m/lib.mjs"].depth, 0);
  assert.equal(byPath["m/mid.mjs"].depth, 1);
  assert.deepEqual(byPath["m/mid.mjs"].via, ["x"]);
  assert.equal(byPath["m/top.mjs"].depth, 2);
  const deps = depsClosure(graph, "m/top.mjs");
  assert.equal(deps.items.find((i) => i.path === "m/lib.mjs").depth, 2);
});

test("findCycles detects the a↔b pair and stays quiet elsewhere", () => {
  const a = parseFile('import { b } from "./b.mjs";\nexport const a = () => b();\n', "cyc/a.mjs");
  const b = parseFile('import { a } from "./a.mjs";\nexport const b = () => a();\n', "cyc/b.mjs");
  const lone = parseFile("export const c = 1;\n", "cyc/c.mjs");
  const graph = buildGraph([a, b, lone]);
  assert.deepEqual(findCycles(graph), [["cyc/a.mjs", "cyc/b.mjs"]]);
  const calm = buildGraph([lone]);
  assert.deepEqual(findCycles(calm), []);
});

test("callersOf lists definitions and call sites", () => {
  const def = parseFile("export function helper() {}\n", "m/lib.mjs");
  const user = parseFile([
    'import { helper } from "./lib.mjs";',
    "function wrap() {",
    "  helper();",
    "}",
    "helper();",
  ].join("\n"), "m/app.mjs");
  const graph = buildGraph([def, user]);
  const res = callersOf(graph, "helper");
  assert.deepEqual(res.definedIn, [{ file: "m/lib.mjs", kind: "function", line: 1, exported: true }]);
  assert.equal(res.calls.length, 2);
  assert.deepEqual(res.calls[0], { file: "m/app.mjs", from: "wrap", line: 3 });
  assert.deepEqual(res.calls[1], { file: "m/app.mjs", from: null, line: 5 });
});

test("parseFile dispatches by extension — one record shape everywhere", () => {
  const py = parseFile("def f():\n    return 1\n", "x.py");
  assert.deepEqual(py.exports.map((e) => e.name), ["f"]);
  const rs = parseFile("pub fn f() {}\n", "x.rs");
  assert.deepEqual(rs.exports.map((e) => e.name), ["f"]);
  const js = parseFile("export function f() {}\n", "x.mjs");
  assert.deepEqual(js.exports.map((e) => e.name), ["f"]);
  // .pyi parses as python, though the default include leaves it out
  const pyi = parseFile("def stub():\n    return 0\n", "x.pyi");
  assert.deepEqual(pyi.exports.map((e) => e.name), ["stub"]);
  // an unmapped extension fails safe into an empty JS-shaped record
  const txt = parseFile("hello world\n", "x.txt");
  assert.deepEqual(txt.symbols, []);
});

test("py self-anchor: `from . import x` in a package __init__ binds the call locally, never a self-loop", () => {
  // the plain form's call is local at parse time — the import EDGE stays null
  const plain = buildGraph([parsePythonFile(
    "from . import top\n\n\ndef top():\n    return 1\n\n\ndef go():\n    return top()\n",
    "pkg/__init__.py",
  )]);
  assert.equal(plain.files["pkg/__init__.py"].imports[0].resolved, null);
  assert.deepEqual(plain.files["pkg/__init__.py"].calls, [
    { from: "go", to: "top", file: null, line: 9 },
  ]);
  assert.deepEqual(findCycles(plain), []);

  // the aliased binding is import-bound; the second pass resolves it through
  // the file's own exports — no unresolved count, no synthetic self-loop
  const aliased = buildGraph([parsePythonFile(
    "from . import top as t\n\n\ndef top():\n    return 1\n\n\ndef go():\n    return t()\n",
    "pkg/__init__.py",
  )]);
  assert.equal(aliased.files["pkg/__init__.py"].imports[0].resolved, null);
  assert.deepEqual(aliased.files["pkg/__init__.py"].calls, [
    { from: "go", to: "top", file: "pkg/__init__.py", line: 9 },
  ]);
  assert.equal(aliased.unresolved, 0);
  assert.deepEqual(findCycles(aliased), []);

  // a name that is neither a local export nor a submodule stays honestly unresolved
  const ghost = buildGraph([parsePythonFile(
    "from . import ghost\n\n\ndef go():\n    return ghost()\n",
    "pkg/__init__.py",
  )]);
  assert.deepEqual(ghost.files["pkg/__init__.py"].calls, []);
  assert.equal(ghost.unresolved, 1);
});
