/**
 * Unit tests for the Rust parser, module tree, and path resolution.
 * Run: node --test skills/change-impact/scripts/lib/codemap-rust.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseRustFile,
  buildRustModuleMap,
  resolveRustPath,
} from "./codemap-rust.mjs";
import { parseFile, buildGraph, findCycles, callersOf } from "./codemap-core.mjs";

test("masking: raw strings, nested block comments, chars vs lifetimes", () => {
  const rec = parseRustFile([
    "pub fn real() -> u32 { 1 }",
    "/* outer /* nested fake(1) */ still fake(2) */",
    "// fake(3)",
    'const S: &str = "fake(4) real(r#\\"fake(5)\\"#)";',
    'const RAW: &str = r#"fake(6) "quoted" fake(7)"#;',
    "const C: char = 'x';",
    "fn generic<T: 'static + Clone>(t: T) { real(t) }",
    "",
  ].join("\n"), "a.rs");
  const names = rec.calls.map((c) => c.to);
  assert.deepEqual(names, ["real"]); // the one genuine call; decls guarded, fakes masked
  // a lifetime must not fake a `static str` symbol
  assert.ok(!rec.symbols.some((s) => s.name === "str" || s.name === "static"));
  assert.ok(rec.symbols.some((s) => s.name === "generic"));
});

test("symbols: depth-0 items with pub qualifiers; impl bodies are not mapped", () => {
  const rec = parseRustFile([
    "pub fn exposed() {}",
    "pub(crate) fn crate_only() {}",
    "fn private() {}",
    "pub struct Point { x: u32 }",
    "pub enum Mode { On, Off }",
    "pub trait Shape { fn area(&self) -> u32; }",
    "pub type Alias = u32;",
    "pub const LIMIT: u32 = 5;",
    "static mut COUNTER: u32 = 0;",
    "const fn const_fn() -> u32 { 1 }",
    "macro_rules! shout { () => {}; }",
    "impl Point {",
    "    fn method(&self) -> u32 { self.x }",
    "}",
    "",
  ].join("\n"), "a.rs");
  const names = rec.symbols.map((s) => s.name);
  assert.ok(names.includes("exposed") && names.includes("crate_only") && names.includes("private"));
  assert.ok(names.includes("Point") && names.includes("Mode") && names.includes("Shape"));
  assert.ok(names.includes("Alias") && names.includes("LIMIT") && names.includes("COUNTER"));
  assert.ok(names.includes("const_fn") && names.includes("shout"));
  assert.ok(!names.includes("method")); // impl bodies stay unmapped
  assert.ok(!names.includes("fn")); // `const fn` is not a const named fn
});

test("exports: pub items and pub(crate) count; pub use is a re-export record", () => {
  const rec = parseRustFile([
    "pub fn a() {}",
    "fn b() {}",
    "pub use crate::m::Thing as T2;",
    "pub(crate) use crate::m::helper;",
    "",
  ].join("\n"), "a.rs");
  const names = rec.exports.map((e) => e.name);
  assert.deepEqual(names, ["a", "T2", "helper"]);
  const t2 = rec.exports.find((e) => e.name === "T2");
  assert.equal(t2.kind, "reexport");
  assert.equal(t2.sourceName, "Thing");
  assert.equal(t2.fromSpec, "crate::m");
});

test("use flattening: nested braces, as-alias, glob, {self}", () => {
  const rec = parseRustFile([
    "use crate::a::{b::{c, d as e}, f};",
    "use crate::g::*;",
    "use crate::h::{self, inner};",
    "",
  ].join("\n"), "a.rs");
  const specs = rec.imports.filter((i) => i.kind === "static").map((i) => i.spec);
  assert.deepEqual(specs, [
    "crate::a::b::c",
    "crate::a::b::d",
    "crate::a::f",
    "crate::g",
    "crate::h::self",
    "crate::h::inner",
  ]);
  const glob = rec.imports.find((i) => i.namespace === "*");
  assert.equal(glob.spec, "crate::g");
});

test("mod records: `mod x;` is a mod-kind edge, inline `mod x {}` is not", () => {
  const rec = parseRustFile([
    "pub mod util;",
    "mod inline {",
    "    fn buried() {}",
    "}",
    "",
  ].join("\n"), "a.rs");
  const mods = rec.imports.filter((i) => i.kind === "mod");
  assert.equal(mods.length, 1);
  assert.equal(mods[0].spec, "util");
  assert.equal(mods[0].label, "mod util");
  assert.ok(rec.symbols.every((s) => s.name !== "buried"));
});

test("module map: root detection, child dirs by file stem, mod.rs children", () => {
  const known = new Set(["src/lib.rs", "src/a.rs", "src/a/b.rs", "src/c/mod.rs", "src/c/d.rs"]);
  const records = [
    parseRustFile("mod a;\nmod c;\n", "src/lib.rs"),
    parseRustFile("pub mod b;\n", "src/a.rs"),
    parseRustFile("pub fn helper() {}\n", "src/a/b.rs"),
    parseRustFile("pub mod d;\n", "src/c/mod.rs"),
    parseRustFile("pub fn deep() {}\n", "src/c/d.rs"),
  ];
  const maps = buildRustModuleMap(records, known);
  assert.equal(maps.moduleToFile.get("crate"), "src/lib.rs");
  assert.equal(maps.moduleToFile.get("crate::a"), "src/a.rs");
  assert.equal(maps.moduleToFile.get("crate::a::b"), "src/a/b.rs");
  assert.equal(maps.moduleToFile.get("crate::c"), "src/c/mod.rs");
  assert.equal(maps.moduleToFile.get("crate::c::d"), "src/c/d.rs");
  // the root file's children live beside it, not in src/lib/
  assert.equal(maps.fileToModule.get("src/lib.rs"), "crate");
});

test("path resolution: crate/self/super, base-module symbols, bare stays null", () => {
  const known = new Set(["src/lib.rs", "src/a.rs", "src/a/b.rs"]);
  const records = [
    parseRustFile("mod a;\npub fn root_fn() {}\n", "src/lib.rs"),
    parseRustFile("pub mod b;\npub fn a_fn() {}\n", "src/a.rs"),
    parseRustFile("pub fn helper() {}\n", "src/a/b.rs"),
  ];
  const maps = buildRustModuleMap(records, known);
  assert.deepEqual(resolveRustPath("src/a.rs", "crate::root_fn", maps), { file: "src/lib.rs", exportName: "root_fn" });
  assert.deepEqual(resolveRustPath("src/a/b.rs", "crate::a::a_fn", maps), { file: "src/a.rs", exportName: "a_fn" });
  assert.deepEqual(resolveRustPath("src/a/b.rs", "self::helper", maps), { file: "src/a/b.rs", exportName: "helper" });
  assert.deepEqual(resolveRustPath("src/a/b.rs", "super::a_fn", maps), { file: "src/a.rs", exportName: "a_fn" });
  assert.deepEqual(resolveRustPath("src/a.rs", "crate::a::b", maps), { file: "src/a/b.rs", exportName: null });
  assert.equal(resolveRustPath("src/a.rs", "std::io::stdout", maps), null);
  assert.equal(resolveRustPath("src/a.rs", "external::thing", maps), null);
});

test("buildGraph: the idiomatic lib↔module cycle is reported, symbols resolve", () => {
  const files = {
    "src/lib.rs": "mod a;\npub fn root_fn() -> u32 { 1 }\n",
    "src/a.rs": "pub fn a_fn() -> u32 { root_fn_helper() }\nuse crate::root_fn as root_fn_helper;\n",
  };
  const graph = buildGraph(Object.entries(files).map(([p, src]) => parseFile(src, p)));
  assert.equal(graph.unresolved, 0);
  assert.deepEqual(findCycles(graph), [["src/a.rs", "src/lib.rs"]]);
  const calls = callersOf(graph, "root_fn");
  assert.equal(calls.definedIn.length, 1);
  assert.deepEqual(calls.calls, [{ file: "src/a.rs", from: "a_fn", line: 1 }]);
});

test("bare external use paths stay unresolved, loudly counted", () => {
  const files = {
    "src/lib.rs": "use std::collections::HashMap;\npub fn make() -> Option<HashMap<String, u32>> { None }\n",
  };
  const graph = buildGraph([parseFile(files["src/lib.rs"], "src/lib.rs")]);
  // the `make` call target is dropped; the unresolved count is the honest signal
  assert.equal(graph.unresolved, 0); // no bare call site — `HashMap::new()` is qualified
  assert.equal(graph.files["src/lib.rs"].imports[0].resolved, null);
});

test("qualified calls a::b() are invisible — the stated blind spot", () => {
  const files = {
    "src/lib.rs": "pub fn target() -> u32 { 1 }\npub fn go() -> u32 { crate::target() }\n",
  };
  const graph = buildGraph([parseFile(files["src/lib.rs"], "src/lib.rs")]);
  assert.equal(graph.files["src/lib.rs"].calls.length, 0);
});

test("dispatch: .rs parses as rust with the same record shape", () => {
  const rec = parseFile("pub fn f() {}\n", "x.rs");
  assert.equal(rec.path, "x.rs");
  assert.deepEqual(rec.exports.map((e) => e.name), ["f"]);
});

test("keyword preceding-chars are unicode-ID-class (D8): an identifier ending in a keyword cannot fake an item", () => {
  // `данныеmod` / `данныеfn` / `данныеuse` are single identifiers whose latin
  // keyword suffix must not read as a declaration (the ASCII \w class missed
  // the Cyrillic tail; the unicode ID class does not)
  const rec = parseRustFile([
    "данныеmod glued;",
    "данныеfn glued_fn() {}",
    "данныеuse crate::m::Thing;",
    "pub mod real_mod;",
    "fn настоящий() {}",
    "",
  ].join("\n"), "a.rs");
  assert.deepEqual(rec.imports.filter((i) => i.kind === "mod").map((i) => i.spec), ["real_mod"]);
  assert.equal(rec.imports.some((i) => i.spec === "crate::m::Thing"), false);
  assert.ok(rec.symbols.some((s) => s.name === "настоящий"));
  assert.ok(!rec.symbols.some((s) => s.name === "glued_fn"));
});
