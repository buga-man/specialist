/**
 * Unit tests for the JavaScript/TypeScript parser and the specifier resolver.
 * Run: node --test skills/change-impact/scripts/lib/codemap-js.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseJsFile, resolveSpecifier } from "./codemap-js.mjs";

test("parseJsFile: the record shape, and a non-string argument is refused", () => {
  assert.throws(() => parseJsFile(null, "a.mjs"), /parseJsFile expects/);
  assert.throws(() => parseJsFile("export const a = 1;\n", null), /parseJsFile expects/);
  const rec = parseJsFile("export const a = 1;\n", "a.mjs");
  assert.equal(rec.path, "a.mjs");
  assert.deepEqual(Object.keys(rec).sort(), ["calls", "exports", "imports", "path", "symbols"]);
});

test("parseJsFile: a BOM is stripped and CRLF keeps the line numbers", () => {
  const rec = parseJsFile("\uFEFFexport function one() {\r\n  return 1;\r\n}\r\n", "a.mjs");
  assert.equal(rec.symbols[0].name, "one");
  assert.equal(rec.symbols[0].line, 1);
  assert.equal(rec.symbols[0].end, 3);
});

test("imports: a static import carries its names, its kind and its line", () => {
  const rec = parseJsFile('import { helper, other as alias } from "./helper.mjs";\n', "a.mjs");
  assert.deepEqual(rec.imports, [
    {
      spec: "./helper.mjs",
      resolved: null,
      names: [
        { name: "helper", alias: null, typeOnly: false },
        { name: "other", alias: "alias", typeOnly: false },
      ],
      namespace: null,
      kind: "static",
      sideEffect: false,
      line: 1,
    },
  ]);
});

test("imports: a type-only import, a dynamic import and a side-effect import keep their kinds", () => {
  const rec = parseJsFile([
    'import type { Shape } from "./shape.ts";',
    'const mod = await import("./lazy.mjs");',
    'import "./side.mjs";',
  ].join("\n"), "a.mjs");
  assert.deepEqual(rec.imports.map((im) => [im.kind, im.spec, im.line]), [
    ["type-only", "./shape.ts", 1],
    ["dynamic", "./lazy.mjs", 2],
    ["static", "./side.mjs", 3],
  ]);
  assert.equal(rec.imports[0].sideEffect, false);
  assert.equal(rec.imports[1].sideEffect, true);
  assert.equal(rec.imports[2].sideEffect, true);
});

test("imports: a default import, a namespace import and a re-export", () => {
  const def = parseJsFile('import def from "./d.mjs";\n', "a.mjs").imports[0];
  assert.deepEqual(def.names, [{ name: "default", alias: "def", typeOnly: false }]);
  assert.equal(def.namespace, null);

  const ns = parseJsFile('import * as ns from "./ns.mjs";\n', "a.mjs").imports[0];
  assert.equal(ns.namespace, "ns");
  assert.deepEqual(ns.names, []);

  const star = parseJsFile('export * from "./all.mjs";\n', "a.mjs").imports[0];
  assert.equal(star.kind, "reexport");
  assert.equal(star.namespace, "*");

  const list = parseJsFile('export { helper as exported } from "./helper.mjs";\n', "a.mjs").imports[0];
  assert.equal(list.kind, "reexport");
  assert.equal(list.namespace, null);
  assert.deepEqual(list.names, [{ name: "helper", alias: "exported", typeOnly: false }]);
});

test("exports: the declared kinds — function, class, const, default, type", () => {
  const rec = parseJsFile([
    "export function fn() {}",
    "export class Cls {}",
    "export const K = 5;",
    "export default function fallback() {}",
    "export type Alias = string;",
    "export interface Shape {}",
  ].join("\n"), "a.mjs");
  assert.deepEqual(rec.exports.map((e) => [e.name, e.kind]), [
    ["fn", "function"],
    ["Cls", "class"],
    ["K", "const"],
    ["default", "function"],
    ["Alias", "type"],
    ["Shape", "type"],
  ]);
  assert.equal(rec.exports[3].local, "fallback");
});

test("exports: a re-export, a star re-export and a local export list", () => {
  const reexport = parseJsFile('export { helper as exported } from "./helper.mjs";\n', "a.mjs").exports[0];
  assert.deepEqual(reexport, {
    name: "exported",
    kind: "reexport",
    local: null,
    from: null,
    sourceName: "helper",
    fromSpec: "./helper.mjs",
    line: 1,
  });

  const star = parseJsFile('export * from "./all.mjs";\n', "a.mjs").exports[0];
  assert.equal(star.name, "*");
  assert.equal(star.kind, "star");
  assert.equal(star.fromSpec, "./all.mjs");

  const local = parseJsFile("const helper = 1;\nexport { helper as exported };\n", "a.mjs").exports[0];
  assert.equal(local.name, "exported");
  assert.equal(local.kind, "const");
  assert.equal(local.local, "helper");
});

test("symbols: the top-level declarations and their kinds", () => {
  const rec = parseJsFile([
    "function f() {}",
    "class C {}",
    "const arrow = (x) => x;",
    "const plain = 1;",
    "let l = 2;",
  ].join("\n"), "a.mjs");
  assert.deepEqual(rec.symbols.map((s) => [s.name, s.kind]), [
    ["f", "function"],
    ["C", "class"],
    ["arrow", "const"],
    ["plain", "const"],
    ["l", "const"],
  ]);
});

test("symbols: a nested declaration is not a top-level symbol", () => {
  const rec = parseJsFile([
    "function outer() {",
    "  function inner() {}",
    "}",
  ].join("\n"), "a.mjs");
  assert.deepEqual(rec.symbols.map((s) => s.name), ["outer"]);
  assert.equal(rec.symbols[0].end, 3);
});

test("calls: a local call and an imported call, and an unknown name is dropped", () => {
  const rec = parseJsFile([
    'import { helper } from "./helper.mjs";',
    "function local() {}",
    "local();",
    "helper();",
    "mystery();",
    "obj.method();",
  ].join("\n"), "a.mjs");
  assert.deepEqual(rec.calls, [
    { from: null, to: "local", target: { kind: "local" }, line: 3 },
    {
      from: null,
      to: "helper",
      target: { kind: "import", spec: "./helper.mjs", exportName: "helper" },
      line: 4,
    },
  ]);
});

test("calls: a call inside a function is attributed to it", () => {
  const rec = parseJsFile([
    "function local() {}",
    "function outer() {",
    "  local();",
    "}",
  ].join("\n"), "a.mjs");
  assert.equal(rec.calls.length, 1);
  assert.equal(rec.calls[0].from, "outer");
  assert.equal(rec.calls[0].line, 3);
});

test("calls: a regex literal is masked — its parentheses are not a call", () => {
  const rec = parseJsFile([
    "function real() {}",
    "const re = /foo(1)/;",
    "real();",
  ].join("\n"), "a.mjs");
  assert.deepEqual(rec.calls.map((c) => c.to), ["real"]);
});

test("resolveSpecifier: an exact path, an extension probe and an index file", () => {
  const known = new Set(["src/lib/util.mjs", "src/lib/index.mjs", "src/util.ts"]);
  assert.equal(resolveSpecifier("src/a.mjs", "./lib/util.mjs", known), "src/lib/util.mjs");
  assert.equal(resolveSpecifier("src/a.mjs", "./lib/util", known), "src/lib/util.mjs");
  assert.equal(resolveSpecifier("src/a.mjs", "./lib", known), "src/lib/index.mjs");
  assert.equal(resolveSpecifier("src/lib/a.mjs", "../util.ts", known), "src/util.ts");
});

test("resolveSpecifier: a bare, a node:, a scoped and a missing specifier stay null", () => {
  const known = new Set(["src/lib/util.mjs"]);
  assert.equal(resolveSpecifier("src/a.mjs", "lodash", known), null);
  assert.equal(resolveSpecifier("src/a.mjs", "node:fs", known), null);
  assert.equal(resolveSpecifier("src/a.mjs", "@scope/pkg", known), null);
  assert.equal(resolveSpecifier("src/a.mjs", "./gone.mjs", known), null);
  assert.equal(resolveSpecifier("src/a.mjs", "", known), null);
});
test("parseJsFile: a re-export does not adopt the clause of a later statement", () => {
  const rec = parseJsFile(
    [
      'export * from "./all.mjs";',
      'import { a, b as c } from "./other.mjs";',
      'export { helper as rehelper } from "./helper.mjs";',
      'export * from "./second.mjs";',
    ].join("\n"),
    "a.mjs",
  );

  const star = rec.imports.find((im) => im.spec === "./all.mjs");
  assert.deepEqual(star.names, []);
  assert.equal(star.namespace, "*");

  const list = rec.imports.find((im) => im.spec === "./helper.mjs");
  assert.equal(list.namespace, null);
  assert.deepEqual(list.names, [{ name: "helper", alias: "rehelper", typeOnly: false }]);

  assert.deepEqual(
    rec.exports.filter((e) => e.kind === "star").map((e) => e.fromSpec),
    ["./all.mjs", "./second.mjs"],
  );
  assert.deepEqual(
    rec.exports.filter((e) => e.kind === "reexport").map((e) => [e.name, e.fromSpec]),
    [["rehelper", "./helper.mjs"]],
  );
});
