/**
 * The code map Rust parser (plan v2, Task 4 —
 * docs/plans/2026-12-10-codemap-python-rust.md). Pure parsing; no I/O, no
 * dependencies (CODESTYLE §2).
 *
 * Contract:
 *   parseRustFile(source, posixPath) → { path, exports, imports, symbols, calls }
 *   buildRustModuleMap(records, known) → { fileToModule, moduleToFile }
 *   resolveRustPath(currentFile, leaf, maps) → { file, exportName } or null
 *
 * Grammar scope, v1:
 *   - masking: `//` and NESTED `/* * /` comments, strings with escapes,
 *     raw strings `r"…"/r#"…"#/br#"…"#`, char literals vs lifetimes
 *     (a lifetime is masked whole so `'static` cannot fake a symbol);
 *   - depth-0 `fn/struct/enum/trait/union/type/const/static/macro_rules!`
 *     with `pub(…)` qualifiers are symbols; `impl` bodies are depth > 0 and
 *     their methods are not mapped (a class is one symbol, the JS parity);
 *   - exports are the pub items plus `pub use` re-exports (chains ride the
 *     existing `resolveExportName`);
 *   - `mod x;` is the file edge (`x.rs` / `x/mod.rs`); inline `mod x { }`
 *     plants no file and its inner tree is not walked;
 *   - `use` paths flatten nested braces, honor `as` and `{self}`, globs
 *     become namespace records; one use statement may produce several
 *     import entries, one per leaf path.
 *
 * Blind spots, stated: qualified calls `a::b()` and method calls are
 * invisible; bare first segments (2015-edition and external crates) do not
 * resolve; one crate per project — the root is the shallowest known
 * `lib.rs`, else `main.rs`; workspaces are out of scope; raw identifiers
 * (`r#type`) are skipped; `foo<T>(…)` misses like TS generics.
 *
 * Module tree (P5): BFS from the root over `mod` declarations. Children of
 * the root file live beside it; children of any other file live in a
 * directory named after that file (`a.rs` → `a/b.rs`, `a/mod.rs` → `a/b.rs`).
 */

import { ID, ID_BODY, ID_HEAD, isIdentifier, lineStarts, lineOf, braceDepthAt, bodyRange, dirOf } from "./codemap-text.mjs";

const CALL_KEYWORDS = new Set([
  "as", "async", "await", "break", "const", "continue", "crate", "dyn",
  "else", "enum", "extern", "false", "fn", "for", "if", "impl", "in", "let",
  "loop", "match", "mod", "move", "mut", "pub", "ref", "return", "self",
  "static", "struct", "super", "trait", "true", "type", "unsafe", "use",
  "where", "while",
]);

/**
 * Blank comments (nested block comments included), strings, raw strings,
 * and char literals/lifetimes at a 1:1 length, newlines preserved.
 */
function maskRust(source) {
  const chars = source.split("");
  const n = chars.length;
  const blank = (idx) => {
    if (idx < n && chars[idx] !== "\n") chars[idx] = " ";
  };
  const isIdChar = (ch) => /[A-Za-z0-9_\p{L}\p{N}]/u.test(ch);
  // consume a raw string starting AT `start` (the `r`); returns the new index
  // or null when the `r` is not a raw-string prefix (e.g. the `r#` of `r#ident`)
  const rawString = (start) => {
    let i = start + 1;
    let hashes = 0;
    if (chars[i] === "#") { while (chars[i] === "#") { hashes++; i++; } }
    if (chars[i] !== '"') return null;
    const close = '"' + "#".repeat(hashes);
    blank(start);
    i++;
    while (i < n) {
      if (chars.slice(i, i + close.length).join("") === close) {
        for (let k = 0; k < close.length; k++) blank(i + k);
        return i + close.length;
      }
      blank(i++);
    }
    return n;
  };
  let i = 0;
  while (i < n) {
    const ch = chars[i];
    const next = i + 1 < n ? chars[i + 1] : "";
    if (ch === "/" && next === "/") {
      while (i < n && chars[i] !== "\n") blank(i++);
    } else if (ch === "/" && next === "*") {
      let depth = 0;
      while (i < n) {
        if (chars[i] === "/" && chars[i + 1] === "*") { blank(i); blank(i + 1); depth++; i += 2; continue; }
        if (chars[i] === "*" && chars[i + 1] === "/") { blank(i); blank(i + 1); depth--; i += 2; if (depth === 0) break; continue; }
        blank(i++);
      }
    } else if (ch === 'b' && (next === '"' || next === 'r')) {
      if (next === '"') {
        blank(i); i++;
        while (i < n) {
          if (chars[i] === "\\") { blank(i); blank(i + 1); i += 2; continue; }
          if (chars[i] === '"') { blank(i); i++; break; }
          blank(i++);
        }
      } else {
        const after = rawString(i + 1);
        if (after !== null) { blank(i); i = after; } else { i++; }
      }
    } else if (ch === 'r' && (next === '"' || next === '#')) {
      const after = rawString(i);
      if (after !== null) i = after; else i++;
    } else if (ch === '"') {
      blank(i); i++;
      while (i < n) {
        if (chars[i] === "\\") { blank(i); blank(i + 1); i += 2; continue; }
        if (chars[i] === '"') { blank(i); i++; break; }
        blank(i++);
      }
    } else if (ch === "'") {
      if (next === "\\") {
        blank(i); blank(i + 1); i += 2;
        while (i < n && chars[i] !== "'" && chars[i] !== "\n") { blank(i); i++; }
        if (chars[i] === "'") { blank(i); i++; }
      } else if (isIdChar(next)) {
        let j = i + 1;
        while (j < n && isIdChar(chars[j])) j++;
        if (chars[j] === "'") { // a char literal: 'x'
          for (let k = i; k <= j; k++) blank(k);
          i = j + 1;
        } else { // a lifetime: 'a — mask whole so it cannot fake a symbol
          for (let k = i; k < j; k++) blank(k);
          i = j;
        }
      } else i++;
    } else i++;
  }
  return chars.join("");
}

const QUAL = "(?:pub(?:\\s*\\([^)]*\\))?\\s+)?";
// the "C" of `extern "C"` is masked to spaces with every string — match the gap
const EXTERN = "(?:extern\\s+)?";
// the char before a keyword is unicode-ID-class, not ASCII \w (D8) — an
// identifier ending in a keyword suffix (`данныеfn`) must not fake an item
const PRECEDING = "(^|[^" + ID_BODY + ".])";
const ITEM_RE = new RegExp(
  PRECEDING + "(" + QUAL + ")" +
  "(?:(?:async\\s+)?(?:unsafe\\s+)?(?:const\\s+)?" + EXTERN + "fn\\s+(" + ID + ")" +
  "|struct\\s+(" + ID + ")" +
  "|enum\\s+(" + ID + ")" +
  "|trait\\s+(" + ID + ")" +
  "|union\\s+(" + ID + ")" +
  "|type\\s+(" + ID + ")" +
  "|(?:const|static)(?:\\s+mut)?\\s+(" + ID + ")\\s*:" +
  "|macro_rules!\\s+(" + ID + "))",
  "gu",
);
const ITEM_KINDS = [
  ["function", 3], ["struct", 4], ["enum", 5], ["trait", 6],
  ["union", 7], ["type", 8], ["const", 9], ["macro", 10],
];

function parseItems(masked, starts) {
  const depth = braceDepthAt(masked);
  const items = [];
  let m;
  ITEM_RE.lastIndex = 0;
  while ((m = ITEM_RE.exec(masked)) !== null) {
    if (depth[m.index] !== 0) continue;
    let kind = null;
    let name = null;
    for (const [itemKind, group] of ITEM_KINDS) {
      if (m[group] !== undefined) { kind = itemKind; name = m[group]; break; }
    }
    if (!name) continue;
    items.push({
      name,
      kind,
      pub: m[2].trim().length > 0,
      line: lineOf(starts, m.index + m[1].length),
      end: lineOf(starts, bodyRange(masked, m.index + m[0].length).end),
    });
  }
  items.sort((a, b) => a.line - b.line || a.name.localeCompare(b.name));
  return items;
}

const MOD_RE = new RegExp(PRECEDING + "(" + QUAL + ")mod\\s+(" + ID + ")\\s*;", "gu");
const USE_RE = new RegExp(PRECEDING + "(" + QUAL + ")use\\s+([^;]+);", "gu");

/** Split on commas at brace depth 0 — `a::{b, c}, d` → ["a::{b, c}", " d"]. */
function splitTopLevel(text) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}") depth--;
    else if (text[i] === "," && depth === 0) { out.push(text.slice(start, i)); start = i + 1; }
  }
  out.push(text.slice(start));
  return out;
}

/** `crate::a::{b::{c,d}, e}` → leaf paths, expanded depth-first. */
function expandUsePath(text) {
  const open = text.indexOf("{");
  if (open === -1) return [text.trim()];
  const head = text.slice(0, open);
  let depth = 0;
  let close = open;
  for (; close < text.length; close++) {
    if (text[close] === "{") depth++;
    else if (text[close] === "}") { depth--; if (depth === 0) break; }
  }
  const inner = text.slice(open + 1, close);
  const tail = text.slice(close + 1);
  const out = [];
  for (const part of splitTopLevel(inner)) {
    for (const leaf of expandUsePath(part + tail)) out.push((head + leaf).trim());
  }
  return out;
}

const AS_RE = new RegExp("\\s+as\\s+(" + ID + ")$", "u");

function parseImports(masked, starts) {
  const imports = [];
  let m;
  MOD_RE.lastIndex = 0;
  while ((m = MOD_RE.exec(masked)) !== null) {
    imports.push({
      spec: m[3],
      resolved: null,
      names: [],
      namespace: null,
      kind: "mod",
      sideEffect: false,
      label: "mod " + m[3],
      line: lineOf(starts, m.index + m[1].length),
    });
  }
  USE_RE.lastIndex = 0;
  while ((m = USE_RE.exec(masked)) !== null) {
    const line = lineOf(starts, m.index + m[1].length);
    const pub = m[2].trim().length > 0;
    for (const leaf of expandUsePath(m[3])) {
      if (leaf.endsWith("::*")) {
        imports.push({
          spec: leaf.slice(0, -"::*".length),
          resolved: null,
          names: [],
          namespace: "*",
          kind: "static",
          sideEffect: false,
          label: leaf,
          line,
        });
        continue;
      }
      const alias = leaf.match(AS_RE);
      const path = alias ? leaf.slice(0, alias.index) : leaf;
      const segments = path.split("::").filter((s) => s !== "");
      const last = segments[segments.length - 1] ?? "";
      imports.push({
        spec: path,
        resolved: null,
        names: [{ name: last, alias: alias ? alias[1] : null, typeOnly: false }],
        namespace: null,
        kind: "static",
        sideEffect: false,
        label: leaf,
        line,
      });
    }
  }
  imports.sort((a, b) => a.line - b.line);
  return imports;
}

/** Exports: the pub items, plus `pub use` re-export mappings. */
function parseExports(masked, starts, items) {
  const exports = [];
  for (const item of items) {
    if (item.pub) {
      exports.push({ name: item.name, kind: item.kind === "macro" ? "function" : item.kind, local: item.name, from: null, sourceName: null, line: item.line });
    }
  }
  USE_RE.lastIndex = 0;
  let m;
  while ((m = USE_RE.exec(masked)) !== null) {
    if (m[2].trim().length === 0) continue; // not a pub use — no re-export
    const line = lineOf(starts, m.index + m[1].length);
    for (const leaf of expandUsePath(m[3])) {
      if (leaf.endsWith("::*")) {
        exports.push({ name: "*", kind: "star", local: null, from: null, sourceName: null, fromSpec: leaf.slice(0, -"::*".length), line });
        continue;
      }
      const alias = leaf.match(AS_RE);
      const path = alias ? leaf.slice(0, alias.index) : leaf;
      const segments = path.split("::").filter((s) => s !== "");
      exports.push({
        name: alias ? alias[1] : segments[segments.length - 1],
        kind: "reexport",
        local: null,
        from: null,
        sourceName: segments[segments.length - 1],
        fromSpec: segments.slice(0, -1).join("::"),
        line,
      });
    }
  }
  return exports;
}

const CALL_RE = new RegExp(
  "(?<![" + ID_BODY + ".:])([" + ID_HEAD + "][" + ID_BODY + "]*)\\s*\\(",
  "gu",
);

function parseCalls(masked, starts, items, imports) {
  const sameFile = new Set(items.map((s) => s.name));
  const bindings = new Map(); // call-name → { spec, exportName }
  for (const im of imports) {
    if (im.kind === "mod" || im.namespace) continue;
    const n = im.names[0];
    if (n && !n.alias) bindings.set(n.name, { spec: im.spec, exportName: n.name });
    else if (n && n.alias) bindings.set(n.alias, { spec: im.spec, exportName: n.name });
  }
  const calls = [];
  let m;
  CALL_RE.lastIndex = 0;
  while ((m = CALL_RE.exec(masked)) !== null) {
    const name = m[1];
    if (CALL_KEYWORDS.has(name) || !isIdentifier(name)) continue;
    const before = masked.slice(Math.max(0, m.index - 16), m.index);
    if (/(?:fn|struct|enum|union|trait|mod)\s+$/u.test(before)) continue; // a declaration
    const line = lineOf(starts, m.index);
    let from = null;
    for (let s = items.length - 1; s >= 0; s--) {
      const sym = items[s];
      if (line >= sym.line && line <= sym.end) { from = sym.name; break; }
    }
    if (sameFile.has(name)) {
      calls.push({ from, to: name, target: { kind: "local" }, line });
    } else if (bindings.has(name)) {
      const b = bindings.get(name);
      calls.push({ from, to: name, target: { kind: "import", spec: b.spec, exportName: b.exportName }, line });
    }
  }
  return calls;
}

export function parseRustFile(source, posixPath) {
  if (typeof source !== "string" || typeof posixPath !== "string") {
    throw new Error("parseRustFile expects (source: string, posixPath: string)");
  }
  const clean = source.replace(/^\uFEFF/, "");
  const masked = maskRust(clean);
  const starts = lineStarts(clean);
  const items = parseItems(masked, starts);
  const imports = parseImports(masked, starts);
  const exports = parseExports(masked, starts, items);
  const calls = parseCalls(masked, starts, items, imports);
  const symbols = items.map(({ name, kind, line, end }) => ({ name, kind, line, end }));
  return { path: posixPath, exports, imports, symbols, calls };
}

/** Children of the root file live beside it; of any other file — in a
 *  directory named after that file (`a.rs` → `a/`, `a/mod.rs` → `a/`). */
function childDirOf(file, isRoot) {
  if (isRoot) return dirOf(file);
  const base = file.slice(file.lastIndexOf("/") + 1);
  const dir = dirOf(file);
  if (base === "mod.rs") return dir;
  const stem = base.replace(/\.rs$/, "");
  return (dir === "" ? "" : dir + "/") + stem;
}

/**
 * The module map (P5): the root is the shallowest known `lib.rs`, else
 * `main.rs`; BFS over `mod` declarations assigns crate-prefixed module paths.
 * A file never reached stays out of the map — its `crate::` paths will not
 * resolve (loudly).
 */
export function buildRustModuleMap(records, known) {
  const fileToModule = new Map();
  const moduleToFile = new Map();
  const rustPaths = records.map((r) => r.path);
  const pick = (predicate) => {
    const hits = rustPaths.filter(predicate).sort(
      (a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b),
    );
    return hits.find((p) => p.endsWith("lib.rs")) ?? hits[0] ?? null;
  };
  const root = pick((p) => p.endsWith("lib.rs")) ?? pick((p) => p.endsWith("main.rs"));
  if (!root) return { fileToModule, moduleToFile };
  const byPath = new Map(records.map((r) => [r.path, r]));
  const queue = [[root, "crate"]];
  fileToModule.set(root, "crate");
  moduleToFile.set("crate", root);
  while (queue.length > 0) {
    const [file, modulePath] = queue.shift();
    const rec = byPath.get(file);
    if (!rec) continue;
    for (const im of rec.imports) {
      if (im.kind !== "mod") continue;
      const childModule = modulePath + "::" + im.spec;
      const dir = childDirOf(file, file === root);
      const childFile = [
        dir + (dir === "" ? "" : "/") + im.spec + ".rs",
        dir + (dir === "" ? "" : "/") + im.spec + "/mod.rs",
      ].find((p) => known.has(p));
      if (!childFile || fileToModule.has(childFile)) continue;
      fileToModule.set(childFile, childModule);
      moduleToFile.set(childModule, childFile);
      queue.push([childFile, childModule]);
    }
  }
  return { fileToModule, moduleToFile };
}

/**
 * Resolve a use-path leaf (`crate::a::b`, `self::x`, `super::super::y`)
 * against the module map. Returns { file, exportName } — exportName is null
 * when the whole path is itself a module. Bare paths return null (external).
 */
export function resolveRustPath(currentFile, leaf, maps) {
  let parts = leaf.split("::").filter((s) => s !== "");
  let base;
  if (parts[0] === "crate") {
    base = "crate";
    parts = parts.slice(1);
  } else if (parts[0] === "self") {
    base = maps.fileToModule.get(currentFile) ?? null;
    parts = parts.slice(1);
  } else if (parts[0] === "super") {
    const current = maps.fileToModule.get(currentFile) ?? null;
    if (!current) return null;
    let hops = current.split("::");
    while (parts[0] === "super") { hops = hops.slice(0, -1); parts = parts.slice(1); }
    base = hops.join("::");
  } else {
    return null; // bare first segment — external crate, unresolved
  }
  if (base === null) return null;
  if (parts[parts.length - 1] === "self") parts = parts.slice(0, -1);
  if (parts.length === 0 && base === "crate") return { file: maps.moduleToFile.get("crate") ?? null, exportName: null };
  const full = base + (parts.length > 0 ? "::" + parts.join("::") : "");
  if (maps.moduleToFile.has(full)) return { file: maps.moduleToFile.get(full), exportName: null };
  for (let cut = parts.length - 1; cut >= 0; cut--) {
    // cut = 0 is the base module itself — `use crate::root_fn` names a symbol
    // that lives directly in the root file
    const candidate = cut === 0 ? base : base + "::" + parts.slice(0, cut).join("::");
    if (maps.moduleToFile.has(candidate)) {
      return { file: maps.moduleToFile.get(candidate), exportName: parts[parts.length - 1] };
    }
  }
  return null;
}
