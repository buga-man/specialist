/**
 * The code map Python parser (plan v2, Task 3 —
 * docs/plans/2026-12-10-codemap-python-rust.md). Pure parsing; no I/O, no
 * dependencies (CODESTYLE §2).
 *
 * Contract (the same record shape as every language):
 *   parsePythonFile(source, posixPath) → { path, exports, imports, symbols, calls }
 *   resolvePythonModule(fromPosix, spec, known, walkUp) → posix path or null
 *   pythonNameFallback(fromPosix, spec, name, known) → posix path or null
 *
 * Grammar scope, v1: `#` comments; single-line strings and triple-quoted
 * strings (f-string interpolations are masked with the string — calls inside
 * are invisible, the parity of JS template literals); top-level `def`,
 * `async def`, `class`, and plain assignments are symbols — indentation is
 * the nesting test; `import a[.b][ as x]` and `from a[.b] import names`
 * (parenthesized, multi-line, `as`) are edges; `from __future__ import …`
 * is skipped (stdlib noise). Every top-level symbol is an export — that is
 * Python's import semantics. Method calls `obj.f()` and attribute chains
 * `a.b.c()` are invisible, the JS parity.
 *
 * Resolution: relative specs (leading dots) walk the dirname minus
 * (level − 1); absolute dotted specs resolve root-relative; candidates are
 * `<path>.py` and `<path>/__init__.py`. A plain `import a.b.c` walks
 * deepest-first upward to the first module that exists (the binding is the
 * top package, but the file edge should point where the integration is);
 * a `from a.b import …` resolves `a.b` exactly, never walking up.
 * Absolute specs get one documented fallback when the root-relative walk
 * (walk-up included) misses: the src-layout suffix match — a known path
 * whose module path (the path minus its `.py` / `/__init__.py` suffix)
 * equals the dotted candidate or ends with "/" + it carries the module
 * (`src/pkg/sub.py` answers `pkg.sub`). Ties resolve deterministically:
 * fewest extra leading segments first (closest to the root), then
 * lexicographic; the first wins. Relative specs have no fallback — they are
 * layout-independent, a miss is final.
 * Unresolvable specs stay `resolved: null` — buildGraph counts the calls
 * bound to them as `unresolved` (CODESTYLE §9: not silently).
 */

import { ID, ID_BODY, ID_HEAD, isIdentifier, lineStarts, lineOf, dirOf } from "./codemap-text.mjs";


const KEYWORDS = new Set([
  "if", "elif", "else", "for", "while", "def", "class", "return", "yield",
  "import", "from", "with", "try", "except", "finally", "raise", "lambda",
  "pass", "break", "continue", "global", "nonlocal", "assert", "del", "in",
  "is", "not", "and", "or", "await", "async", "match", "case",
]);

/**
 * Blank comments and strings, replacing every masked char with a space but
 * keeping newlines, so the masked text stays 1:1 with the original. The
 * r/b/f/u prefixes before quotes stay as text — they read as identifiers
 * and are harmless.
 */
function maskPython(source) {
  const chars = source.split("");
  const n = chars.length;
  const blank = (idx) => {
    if (idx < n && chars[idx] !== "\n") chars[idx] = " ";
  };
  let i = 0;
  while (i < n) {
    const ch = chars[i];
    if (ch === "#") {
      while (i < n && chars[i] !== "\n") blank(i++);
    } else if (ch === "'" || ch === '"') {
      const triple = ch + ch + ch;
      if (chars.slice(i, i + 3).join("") === triple) {
        i += 3;
        while (i < n) {
          if (chars.slice(i, i + 3).join("") === triple) { blank(i); blank(i + 1); blank(i + 2); i += 3; break; }
          blank(i++);
        }
      } else {
        const quote = ch;
        blank(i); i++;
        while (i < n && chars[i] !== "\n") {
          if (chars[i] === "\\") { blank(i); blank(i + 1); i += 2; continue; }
          if (chars[i] === quote) { blank(i); i++; break; }
          blank(i++);
        }
      }
    } else i++;
  }
  return chars.join("");
}

const DEF_RE = new RegExp("(?:async\\s+)?def\\s+(" + ID + ")", "gu");
const CLASS_RE = new RegExp("class\\s+(" + ID + ")", "gu");
// no /g flag — stateless, safe to reuse per line (hoisted out of parseSymbols)
const ASSIGN_RE = new RegExp("^(" + ID + ")\\s*(:[^=\\n]+)?=(?!=)", "u");

/** True when the offset starts its line — python nesting is indentation, so
 *  any indent before the statement means a nested definition, not a symbol. */
function atTopLevel(masked, offset) {
  let i = offset;
  while (i > 0 && masked[i - 1] !== "\n") i--;
  return i === offset;
}

/** Last line (1-based) of the block: the trailing run of indented lines.
 *  Blank lines stay pending — they only extend the block when an indented
 *  line follows, so a trailing blank never becomes part of the body. */
function blockEnd(masked, starts, from) {
  const total = starts.length;
  let line = lineOf(starts, from);
  let end = line;
  while (line < total) {
    const start = starts[line]; // the next line's offset
    let j = start;
    while (j < masked.length && (masked[j] === " " || masked[j] === "\t")) j++;
    if (j >= masked.length || masked[j] === "\n") { line++; continue; } // blank — pending
    if (j > start) { end = ++line; continue; } // indented — still inside
    break;
  }
  return end;
}

function parseSymbols(masked, starts) {
  const symbols = [];
  let m;
  DEF_RE.lastIndex = 0;
  while ((m = DEF_RE.exec(masked)) !== null) {
    if (!atTopLevel(masked, m.index)) continue;
    symbols.push({
      name: m[1],
      kind: "function",
      line: lineOf(starts, m.index),
      end: blockEnd(masked, starts, m.index),
    });
  }
  CLASS_RE.lastIndex = 0;
  while ((m = CLASS_RE.exec(masked)) !== null) {
    if (!atTopLevel(masked, m.index)) continue;
    symbols.push({
      name: m[1],
      kind: "class",
      line: lineOf(starts, m.index),
      end: blockEnd(masked, starts, m.index),
    });
  }
  for (let li = 0; li < starts.length; li++) {
    // only the first line-segment matters: `name = …` starts the line
    const lineText = masked.slice(starts[li], li + 1 < starts.length ? starts[li + 1] : masked.length);
    const am = lineText.match(ASSIGN_RE);
    if (!am) continue;
    const before = am[1];
    const eqAt = am.index + am[0].length - 1;
    if (eqAt > 0 && "+-*/%&|^@<>!:".includes(lineText[eqAt - 1])) continue; // augmented / walrus
    symbols.push({
      name: before,
      kind: "const",
      line: li + 1,
      end: blockEnd(masked, starts, starts[li]),
    });
  }
  symbols.sort((a, b) => a.line - b.line || a.name.localeCompare(b.name));
  return symbols;
}

// the char before the keyword is unicode-ID-class, not ASCII \w (D8) — a
// Cyrillic identifier glued to `import` must not fake an import statement
const MODULE_RE = new RegExp("(^|[^" + ID_BODY + ".])import\\s+([^\\n#]+)", "gu");
const FROM_RE = new RegExp(
  "(^|[^" + ID_BODY + ".])\\s*from\\s+([.][" + ID_BODY + ".]*|[" + ID_HEAD + "][" + ID_BODY + ".]*)\\s+import\\b",
  "gu",
);

/** " b as c , d " → [{ name, alias, typeOnly: false }] — unknown pieces skipped. */
function parsePythonNames(clause) {
  const names = [];
  for (const part of clause.split(",")) {
    const piece = part.trim();
    if (!piece) continue;
    const m = piece.match(new RegExp("^(" + ID + ")(?:\\s+as\\s+(" + ID + "))?$", "u"));
    if (!m) continue;
    names.push({ name: m[1], alias: m[2] ?? null, typeOnly: false });
  }
  return names;
}

function parseImports(masked, starts) {
  const imports = [];
  let m;
  FROM_RE.lastIndex = 0;
  while ((m = FROM_RE.exec(masked)) !== null) {
    const spec = m[2];
    if (spec === "__future__") continue;
    const line = lineOf(starts, m.index + m[1].length);
    let offset = m.index + m[0].length;
    while (offset < masked.length && /\s/.test(masked[offset])) offset++;
    let clause;
    if (masked[offset] === "(") {
      const close = masked.indexOf(")", offset);
      if (close === -1) clause = masked.slice(offset + 1);
      else clause = masked.slice(offset + 1, close);
    } else {
      let end = masked.indexOf("\n", offset);
      if (end === -1) end = masked.length;
      clause = masked.slice(offset, end);
    }
    imports.push({
      spec,
      resolved: null,
      names: parsePythonNames(clause),
      namespace: null,
      kind: "static",
      sideEffect: false,
      line,
    });
  }
  MODULE_RE.lastIndex = 0;
  while ((m = MODULE_RE.exec(masked)) !== null) {
    const listAt = m.index + m[0].length - m[2].length; // where the module list starts
    // skip the `import` keyword of a from-statement — FROM_RE owns that form
    const lineStart = masked.lastIndexOf("\n", Math.max(0, m.index - 1)) + 1;
    const guard = new RegExp(
      "(^|[^" + ID_BODY + ".])\\s*from\\s+([.][" + ID_BODY + ".]*|[" + ID_HEAD + "][" + ID_BODY + ".]*)\\s*$",
      "u",
    );
    if (guard.test(masked.slice(lineStart, m.index))) continue;
    const line = lineOf(starts, listAt);
    let end = masked.indexOf("\n", listAt);
    if (end === -1) end = masked.length;
    const rest = masked.slice(listAt, end);
    for (const part of rest.split(",")) {
      const piece = part.trim();
      if (!piece) continue;
      const pm = piece.match(new RegExp("^([.][" + ID_BODY + ".]*|[" + ID_HEAD + "][" + ID_BODY + ".]*)(?:\\s+as\\s+(" + ID + "))?$", "u"));
      if (!pm) continue;
      imports.push({
        spec: pm[1],
        resolved: null,
        names: [],
        namespace: pm[2] ?? null,
        kind: "static",
        sideEffect: false,
        label: pm[2] ? pm[1] + " as " + pm[2] : pm[1],
        line,
      });
    }
  }
  imports.sort((a, b) => a.line - b.line);
  return imports;
}

/** Every top-level symbol is an export — Python's import semantics. */
function parseExports(symbols) {
  return symbols.map((s) => ({
    name: s.name,
    kind: s.kind,
    local: s.name,
    from: null,
    sourceName: null,
    line: s.line,
  }));
}

const CALL_RE = new RegExp(
  "(?<![" + ID_BODY + ".])([" + ID_HEAD + "][" + ID_BODY + "]*)\\s*\\(",
  "gu",
);

function parseCalls(masked, starts, symbols, imports) {
  const sameFile = new Set(symbols.map((s) => s.name));
  const bindings = new Map(); // call-name → { spec, exportName }
  for (const im of imports) {
    for (const n of im.names) bindings.set(n.alias ?? n.name, { spec: im.spec, exportName: n.name });
  }
  const calls = [];
  let m;
  CALL_RE.lastIndex = 0;
  while ((m = CALL_RE.exec(masked)) !== null) {
    const name = m[1];
    if (KEYWORDS.has(name) || !isIdentifier(name)) continue;
    const before = masked.slice(Math.max(0, m.index - 12), m.index);
    if (/(?:def|class)\s+$/u.test(before)) continue; // a declaration, not a call
    const line = lineOf(starts, m.index);
    let from = null;
    for (let s = symbols.length - 1; s >= 0; s--) {
      const sym = symbols[s];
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

export function parsePythonFile(source, posixPath) {
  if (typeof source !== "string" || typeof posixPath !== "string") {
    throw new Error("parsePythonFile expects (source: string, posixPath: string)");
  }
  const clean = source.replace(/^\uFEFF/, "");
  const masked = maskPython(clean);
  const starts = lineStarts(clean);
  const symbols = parseSymbols(masked, starts);
  const imports = parseImports(masked, starts);
  const exports = parseExports(symbols);
  const calls = parseCalls(masked, starts, symbols, imports);
  return { path: posixPath, exports, imports, symbols, calls };
}

/** Candidates for a module path, package-aware: `a/b` → a/b.py, a/b/__init__.py. */
function moduleCandidates(pathNoExt, known) {
  const out = [];
  for (const candidate of [pathNoExt + ".py", pathNoExt + "/__init__.py"]) {
    if (known.has(candidate) && !out.includes(candidate)) out.push(candidate);
  }
  return out;
}

/**
 * Resolve a Python import spec against the known file set. `walkUp` is for
 * plain `import a.b.c` statements: deepest-first, then up to the first
 * existing module. A `from` import resolves its module exactly (walkUp off).
 */
export function resolvePythonModule(fromPosix, spec, known, walkUp) {
  if (!spec) return null;
  let level = 0;
  while (spec[level] === ".") level++;
  const rest = spec.slice(level);
  const restParts = rest === "" ? [] : rest.split(".");
  let baseParts;
  if (level > 0) {
    baseParts = dirOf(fromPosix).split("/").filter((p) => p !== "");
    const drop = level - 1;
    if (drop > baseParts.length) return null; // above the project root — unresolvable
    baseParts = baseParts.slice(0, baseParts.length - drop);
  } else {
    baseParts = []; // absolute — resolved root-relative
  }
  let parts = [...baseParts, ...restParts];
  while (true) {
    const hits = moduleCandidates(parts.join("/"), known);
    if (hits.length > 0) return hits[0];
    if (!walkUp || parts.length <= baseParts.length) {
      // relative specs are layout-independent — a miss is final; an absolute
      // spec gets the src-layout suffix match before it gives up
      return level > 0 ? null : suffixMatchModule(restParts, known);
    }
    parts.pop();
  }
}

/**
 * The src-layout fallback for absolute specs: a known path whose module path
 * (the path minus its `.py` / `/__init__.py` suffix) equals the dotted
 * candidate or ends with "/" + it carries the module — `src/pkg/sub.py`
 * answers `pkg.sub`. Deterministic on ties: fewest extra leading segments
 * (closest to the root) first, then lexicographic; the first wins.
 */
function suffixMatchModule(dottedParts, known) {
  const target = dottedParts.join("/");
  const hits = [];
  for (const path of known) {
    const mod = path.endsWith("/__init__.py")
      ? path.slice(0, -"/__init__.py".length)
      : path.endsWith(".py") ? path.slice(0, -3) : null;
    if (mod === null) continue;
    if (mod !== target && !mod.endsWith("/" + target)) continue;
    hits.push({ path, extra: mod.split("/").length - dottedParts.length });
  }
  hits.sort((a, b) => a.extra - b.extra || a.path.localeCompare(b.path));
  return hits.length > 0 ? hits[0].path : null;
}

/**
 * The per-name fallback for `from pkg import x` when `x` is not an export of
 * the resolved module: try it as a submodule of the package instead. A plain
 * module file (`from mod import f`) has no submodules — null.
 */
export function pythonNameFallback(fromPosix, spec, name, known) {
  const module = resolvePythonModule(fromPosix, spec, known, false);
  if (!module || !module.endsWith("/__init__.py")) return null;
  const dir = module.slice(0, -"/__init__.py".length);
  const hits = moduleCandidates((dir === "" ? "" : dir + "/") + name, known);
  return hits[0] ?? null;
}
