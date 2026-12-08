/**
 * The code map core — pure parsing and graph queries over JavaScript/TypeScript
 * sources. No I/O, no git, no dependencies (CODESTYLE §2).
 *
 * Contract:
 *   parseFile(source, posixPath)  → { path, exports, imports, symbols, calls }
 *   buildGraph(parsedList)        → { files: { <posix>: record }, unresolved }
 *   impactClosure(graph, path)    → { root, items: [{ path, depth, via }] }
 *   depsClosure(graph, path)      → { root, items: [{ path, depth, via }] }
 *   callersOf(graph, name)        → { name, definedIn: [...], calls: [...] }
 *   findCycles(graph)             → [[posix, ...], ...] — self-loops and SCC > 1
 *
 * The parser is heuristic by design: a masking pass blanks strings, template
 * literals (interpolations included), comments, and regex literals at a 1:1
 * length, so every offset and line number of the masked text matches the
 * original. Known blind spots, accepted in v1:
 *   - calls inside template interpolations are invisible;
 *   - object/class method definitions sharing a name with a known symbol look
 *     like calls;
 *   - TS generic call sites (`foo<T>(x)`) are missed (the `<` breaks the
 *     name-paren pattern);
 *   - quoted import/export names (`{ "x" as y }`) are skipped.
 * Two classes of call sites are left out, on purpose and out loud:
 *   - calls whose name matches neither a same-file symbol nor an import
 *     binding (callbacks, host globals) are dropped at parse time;
 *   - calls bound to an import whose specifier cannot resolve (node:, bare
 *     packages) are kept only as counts — buildGraph reports them as
 *     `unresolved` (CODESTYLE §9: not silently).
 *
 * Layers: this file is the pure half; codemap-fs.mjs owns files and digests;
 * codemap.mjs is the CLI. Consumers of the queries: the CLI only.
 * Fail-safe: any source text parses — the worst case is an empty record; the
 * functions throw only on programmer-visible misuse (bad arguments).
 */

export const CODEMAP_SHAPE_VERSION = 1;

export const CODEMAP_EXTS = [".mjs", ".ts", ".js"];

const ID_HEAD = "\\p{L}\\p{Nl}$_";
const ID_BODY = "\\p{L}\\p{Nl}\\p{Mn}\\p{Mc}\\p{Nd}\\p{Pc}$_";
const ID = "[" + ID_HEAD + "][" + ID_BODY + "]*";
const ID_RE = new RegExp("^" + ID + "$", "u");

const KEYWORDS = new Set([
  "if", "for", "while", "switch", "catch", "function", "return", "typeof",
  "do", "else", "case", "delete", "void", "in", "of", "instanceof", "yield",
  "await", "throw", "new", "super", "import", "require", "try", "with",
  "debugger", "console",
]);

/** The chars after which a `/` starts a regex literal rather than division. */
const REGEX_PRECEDERS = new Set([
  "", "(", ",", "=", ":", "[", "!", "&", "|", "?", "{", "}", ";", "~", "^",
  "%", "<", ">", "+", "-", "*",
]);

const REGEX_ALLOWED_WORDS = new Set([
  "return", "typeof", "case", "in", "of", "instanceof", "new", "delete",
  "void", "do", "else", "yield", "await",
]);

const IDWORD = /[A-Za-z0-9_$\p{L}\p{N}]/u;

/**
 * Blank strings, templates (interpolations included), comments, and regex
 * literals, replacing every masked char with a space but keeping newlines, so
 * the masked text stays 1:1 with the original.
 */
function maskSource(source) {
  const chars = source.split("");
  const n = chars.length;
  const blank = (idx) => {
    if (idx < n && chars[idx] !== "\n") chars[idx] = " ";
  };
  let i = 0;
  let prev = ""; // the last non-space char kept in the output
  let prevWord = ""; // the identifier immediately before the cursor
  while (i < n) {
    const ch = chars[i];
    const next = i + 1 < n ? chars[i + 1] : "";
    if (ch === "/" && next === "/") {
      while (i < n && chars[i] !== "\n") blank(i++);
    } else if (ch === "/" && next === "*") {
      blank(i); blank(i + 1); i += 2;
      while (i < n) {
        if (chars[i] === "*" && chars[i + 1] === "/") { blank(i); blank(i + 1); i += 2; break; }
        blank(i++);
      }
    } else if (ch === "/" && (REGEX_PRECEDERS.has(prev) || REGEX_ALLOWED_WORDS.has(prevWord))) {
      // a candidate regex literal — mask it, but roll back if no `/` closes it
      const saved = chars.slice(i, Math.min(i + 4096, n));
      const start = i;
      blank(i); i++;
      let inClass = false;
      let closed = false;
      while (i < n && chars[i] !== "\n") {
        if (chars[i] === "\\") { blank(i); blank(i + 1); i += 2; continue; }
        if (chars[i] === "[") inClass = true;
        else if (chars[i] === "]") inClass = false;
        else if (chars[i] === "/" && !inClass) { blank(i); i++; closed = true; break; }
        blank(i++);
      }
      if (!closed) {
        chars.splice(start, saved.length, ...saved);
        prev = ch; prevWord = "";
        continue; // division after all — resume after the `/`
      }
      while (i < n && /[dgimsuvy]/.test(chars[i])) blank(i++);
      prev = "/"; prevWord = "";
    } else if (ch === '"' || ch === "'") {
      const quote = ch;
      blank(i); i++;
      while (i < n) {
        if (chars[i] === "\\") { blank(i); blank(i + 1); i += 2; continue; }
        if (chars[i] === quote) { blank(i); i++; break; }
        blank(i++);
      }
    } else if (ch === "`") {
      blank(i); i++;
      let braceDepth = 0;
      while (i < n) {
        if (chars[i] === "\\") { blank(i); blank(i + 1); i += 2; continue; }
        if (braceDepth === 0 && chars[i] === "`") { blank(i); i++; break; }
        if (braceDepth === 0 && chars[i] === "$" && chars[i + 1] === "{") {
          braceDepth = 1; blank(i); blank(i + 1); i += 2; continue;
        }
        if (braceDepth > 0) {
          if (chars[i] === "{") braceDepth++;
          else if (chars[i] === "}") {
            braceDepth--;
            if (braceDepth === 0) { blank(i); i++; continue; }
          }
        }
        blank(i++);
      }
    } else {
      if (IDWORD.test(ch)) prevWord = IDWORD.test(prev) ? prevWord + ch : ch;
      else prevWord = "";
      prev = ch;
      i++;
    }
  }
  return chars.join("");
}

function lineStarts(source) {
  const starts = [0];
  for (let i = 0; i < source.length; i++) if (source[i] === "\n") starts.push(i + 1);
  return starts;
}

function lineOf(starts, offset) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

function isIdentifier(text) {
  return ID_RE.test(text);
}

/** Read a string literal from the ORIGINAL text at (or after) an offset. */
function readStringLiteral(original, from) {
  let i = from;
  while (i < original.length && /\s/.test(original[i])) i++;
  const quote = original[i];
  if (quote !== '"' && quote !== "'" && quote !== "`") return null;
  let value = "";
  i++;
  while (i < original.length) {
    const ch = original[i];
    if (ch === "\\") { value += original[i + 1] ?? ""; i += 2; continue; }
    if (ch === quote) return { value, end: i + 1 };
    value += ch;
    i++;
  }
  return null;
}

/** Parse "{ a, b as c, type T }" → names; quoted names are skipped (v1). */
function parseNamedList(text) {
  const inner = text.trim().replace(/^\{/, "").replace(/\}$/, "");
  const names = [];
  for (const part of inner.split(",")) {
    const piece = part.trim();
    if (!piece) continue;
    const m = piece.match(
      new RegExp("^(type\\s+)?(" + ID + ")(?:\\s+as\\s+(" + ID + "))?$", "u"),
    );
    if (!m) continue;
    names.push({ name: m[2], alias: m[3] ?? null, typeOnly: Boolean(m[1]) });
  }
  return names;
}

/**
 * Find the `from` keyword of an import/export clause: the first `from` whose
 * following non-space char in the ORIGINAL text is a quote. The scan never
 * crosses a `;` — a local export list must not adopt the `from` of a later
 * import statement. Returns { clause, spec } or null (bare / local forms).
 */
function findFrom(masked, original, from) {
  const re = /\bfrom\b/g;
  re.lastIndex = from;
  let m;
  while ((m = re.exec(masked)) !== null) {
    const hit = m.index;
    const clause = masked.slice(from, hit);
    if (clause.includes(";")) return null;
    if (hit > 0 && /[\w$\p{L}\p{N}.]/u.test(masked[hit - 1])) continue;
    let probe = hit + m[0].length;
    while (probe < original.length && /\s/.test(original[probe])) probe++;
    if (original[probe] === '"' || original[probe] === "'" || original[probe] === "`") {
      const literal = readStringLiteral(original, probe);
      if (literal) return { clause, spec: literal.value };
    }
  }
  return null;
}

const NS_CLAUSE_RE = new RegExp("\\*\\s*(?:as\\s+(" + ID + "))?", "u");
const LIST_CLAUSE_RE = /\{[^}]*\}/;

function parseImports(masked, original, starts) {
  const imports = [];
  const kw = /(^|[^\w$.])(import|export)\b/gu;
  let m;
  while ((m = kw.exec(masked)) !== null) {
    const kind = m[2];
    const after = m.index + m[0].length;
    const line = lineOf(starts, m.index);
    if (kind === "import") {
      let offset = after;
      let typeOnly = false;
      const typeMatch = masked.slice(offset).match(/^(\s+)type\b/);
      if (typeMatch) { typeOnly = true; offset += typeMatch[0].length; }
      const trimmed = masked.slice(offset).replace(/^\s+/, "");
      if (trimmed.startsWith("(")) {
        // dynamic import — the specifier lives in the original text
        const paren = original.indexOf("(", offset);
        const literal = paren === -1 ? null : readStringLiteral(original, paren + 1);
        if (literal) {
          imports.push({ spec: literal.value, resolved: null, names: [], namespace: null, kind: "dynamic", sideEffect: true, line });
        }
        continue;
      }
      if (trimmed.startsWith(".")) continue; // import.meta
      const found = findFrom(masked, original, offset);
      if (found) {
        const clause = found.clause.replace(/^\s*type\b/, "");
        const names = [];
        let namespace = null;
        const defMatch = clause.match(new RegExp("^\\s*(" + ID + ")\\s*,?", "u"));
        if (defMatch) names.push({ name: "default", alias: defMatch[1], typeOnly: false });
        const nsMatch = clause.match(NS_CLAUSE_RE);
        if (nsMatch && nsMatch.index !== undefined && clause.slice(nsMatch.index).startsWith("*")) {
          namespace = nsMatch[1] ?? "*";
        }
        const listMatch = clause.match(LIST_CLAUSE_RE);
        if (listMatch) names.push(...parseNamedList(listMatch[0]));
        imports.push({
          spec: found.spec,
          resolved: null,
          names,
          namespace,
          kind: typeOnly ? "type-only" : "static",
          sideEffect: false,
          line,
        });
        continue;
      }
      // bare side-effect import — the clause is empty, the string follows
      const literal = readStringLiteral(original, offset);
      if (literal) {
        imports.push({ spec: literal.value, resolved: null, names: [], namespace: null, kind: "static", sideEffect: true, line });
      }
    } else {
      // export — only the re-export forms produce import entries
      let offset = after;
      const typeMatch = masked.slice(offset).match(/^\s*type\b/);
      if (typeMatch) offset += typeMatch[0].length;
      const body = masked.slice(offset).replace(/^\s+/, "");
      if (!body.startsWith("{") && !body.startsWith("*")) continue;
      const found = findFrom(masked, original, offset);
      if (!found) continue; // local export list — parseExports handles it
      const names = [];
      let namespace = null;
      const starMatch = body.match(NS_CLAUSE_RE);
      if (starMatch && body.slice(starMatch.index).startsWith("*")) namespace = starMatch[1] ?? "*";
      const listMatch = body.match(LIST_CLAUSE_RE);
      if (listMatch) names.push(...parseNamedList(listMatch[0]));
      imports.push({ spec: found.spec, resolved: null, names, namespace, kind: "reexport", sideEffect: false, line });
    }
  }
  return imports;
}

const VAR_RE = new RegExp("(^|[^\\w$.])(const|let|var)\\s+(" + ID + ")(\\s*:[^=;\\n]*)?\\s*=", "gu");
const DECL_RE = new RegExp("(^|[^\\w$.])(async\\s+)?(function\\s*\\*?\\s+(" + ID + ")|class\\s+(" + ID + "))", "gu");

/** Sniff whether a const/let initializer is a function value. */
function varKind(masked, at) {
  const rest = masked.slice(at).replace(/^\s*=\s*/, "");
  if (/^(async\s*)?function\b/.test(rest)) return "function";
  if (/^(async\s*)?\(/.test(rest) && rest.includes("=>")) return "function";
  if (new RegExp("^" + ID + "\\s*=>", "u").test(rest)) return "function";
  return "const";
}

/** Body range of a declaration: its first "real" brace (params braces skipped). */
function bodyRange(masked, from) {
  let i = from;
  const n = masked.length;
  while (i < n) {
    const ch = masked[i];
    if (ch === ";") return { end: i };
    if (ch === "{") {
      let depth = 0;
      let j = i;
      for (; j < n; j++) {
        if (masked[j] === "{") depth++;
        else if (masked[j] === "}") { depth--; if (depth === 0) break; }
      }
      const follower = masked[j + 1];
      if (follower === ")" || follower === "," || follower === "]") { i = j + 1; continue; }
      return { end: Math.min(j, n - 1) };
    }
    i++;
  }
  return { end: n - 1 };
}

function braceDepthAt(text) {
  const depth = new Array(text.length).fill(0);
  let d = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "{") d++;
    else if (ch === "}") d = Math.max(0, d - 1);
    depth[i] = d;
  }
  return depth;
}

function parseSymbols(masked, starts) {
  const symbols = [];
  const depth = braceDepthAt(masked);
  let m;
  DECL_RE.lastIndex = 0;
  while ((m = DECL_RE.exec(masked)) !== null) {
    if (depth[m.index] !== 0) continue;
    const name = m[4] ?? m[5];
    const kind = m[3].startsWith("class") ? "class" : "function";
    const range = bodyRange(masked, m.index + m[0].length);
    symbols.push({ name, kind, line: lineOf(starts, m.index), end: lineOf(starts, range.end) });
  }
  VAR_RE.lastIndex = 0;
  while ((m = VAR_RE.exec(masked)) !== null) {
    if (depth[m.index] !== 0) continue;
    const range = bodyRange(masked, m.index + m[0].length);
    symbols.push({
      name: m[3],
      kind: varKind(masked, m.index + m[0].length),
      line: lineOf(starts, m.index),
      end: lineOf(starts, range.end),
    });
  }
  symbols.sort((a, b) => a.line - b.line || a.name.localeCompare(b.name));
  return symbols;
}

const CALL_RE = new RegExp(
  "(?<![" + ID_BODY + ".])([" + ID_HEAD + "][" + ID_BODY + "]*)\\s*\\(",
  "gu",
);

function parseCalls(masked, starts, symbols, imports) {
  const sameFile = new Set(symbols.map((s) => s.name));
  const bindings = new Map(); // call-name → { spec, exportName }
  for (const im of imports) {
    if (im.kind === "reexport" || im.kind === "dynamic" || im.kind === "require") continue;
    for (const n of im.names) {
      if (n.typeOnly) continue;
      bindings.set(n.alias ?? n.name, { spec: im.spec, exportName: n.name });
    }
  }
  const calls = [];
  let m;
  CALL_RE.lastIndex = 0;
  while ((m = CALL_RE.exec(masked)) !== null) {
    const name = m[1];
    if (KEYWORDS.has(name) || !isIdentifier(name)) continue;
    const before = masked.slice(Math.max(0, m.index - 12), m.index);
    if (/function\s*\*?\s*$/.test(before)) continue; // a declaration, not a call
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

const TYPE_EXPORT_RE = new RegExp("^(type|interface|enum)\\s+(" + ID + ")", "u");
const DECL_EXPORT_RE = new RegExp(
  "^(?:(async\\s+)?(function\\s*\\*?\\s+|class\\s+)(" + ID + ")|(const|let|var)\\s+(" + ID + "))",
  "u",
);

function parseExports(masked, original, starts, symbols) {
  const exports = [];
  const kw = /(^|[^\w$.])export\s+/gu;
  let m;
  while ((m = kw.exec(masked)) !== null) {
    const after = m.index + m[0].length;
    const line = lineOf(starts, m.index);
    const rest = masked.slice(after);
    if (/^default\b/.test(rest)) {
      const body = masked.slice(after + 7).replace(/^\s+/, "");
      let kind = "const";
      if (/^(async\s+)?function\b/.test(body)) kind = "function";
      else if (/^class\b/.test(body)) kind = "class";
      const named = body.match(new RegExp("^(?:async\\s+)?(?:function\\s*\\*?|class)\\s+(" + ID + ")", "u"));
      exports.push({ name: "default", kind, local: named ? named[1] : null, from: null, sourceName: null, line });
      continue;
    }
    const typeMatch = rest.match(TYPE_EXPORT_RE);
    if (typeMatch) {
      exports.push({ name: typeMatch[2], kind: "type", local: typeMatch[2], from: null, sourceName: null, line });
      continue;
    }
    const declMatch = rest.match(DECL_EXPORT_RE);
    if (declMatch) {
      const isClass = Boolean(declMatch[2]) && declMatch[2].startsWith("class");
      const name = declMatch[3] ?? declMatch[5];
      const kind = declMatch[2] ? (isClass ? "class" : "function") : varKind(masked, after + declMatch[0].length);
      exports.push({ name, kind, local: name, from: null, sourceName: null, line });
      continue;
    }
    const starMatch = /^\*(?:\s*as\s+(" + ID +))?/u.exec(rest);
    const listMatch = rest.match(LIST_CLAUSE_RE);
    const found = findFrom(masked, original, after);
    if (found) {
      // re-export — the import entries carry the edge; record the mapping
      if (listMatch) {
        for (const n of parseNamedList(listMatch[0])) {
          exports.push({ name: n.alias ?? n.name, kind: "reexport", local: null, from: null, sourceName: n.name, fromSpec: found.spec, line });
        }
      } else if (starMatch) {
        exports.push({ name: "*", kind: "star", local: null, from: null, sourceName: null, fromSpec: found.spec, line });
      }
      continue;
    }
    if (listMatch) {
      // local export list: `export { b as c }` exposes b under the name c
      for (const n of parseNamedList(listMatch[0])) {
        const local = n.name;
        const exported = n.alias ?? n.name;
        const sym = symbols.find((s) => s.name === local);
        exports.push({ name: exported, kind: sym ? sym.kind : "const", local, from: null, sourceName: null, line });
      }
    }
  }
  return exports;
}

export function parseFile(source, posixPath) {
  if (typeof source !== "string" || typeof posixPath !== "string") {
    throw new Error("parseFile expects (source: string, posixPath: string)");
  }
  const clean = source.replace(/^\uFEFF/, "");
  const masked = maskSource(clean);
  const starts = lineStarts(clean);
  const symbols = parseSymbols(masked, starts);
  const imports = parseImports(masked, clean, starts);
  const exports = parseExports(masked, clean, starts, symbols);
  const calls = parseCalls(masked, starts, symbols, imports);
  return { path: posixPath, exports, imports, symbols, calls };
}

/** Resolve a specifier against the known file set (pure — no fs). */
export function resolveSpecifier(fromPosix, spec, known) {
  if (!spec || /^(node:|[A-Za-z][\w+.]*:|@|[\w$])/.test(spec)) return null;
  if (!spec.startsWith("./") && !spec.startsWith("../") && !spec.startsWith("/")) return null;
  const baseParts = fromPosix.split("/").slice(0, -1);
  const parts = spec.startsWith("/") ? [] : [...baseParts];
  for (const piece of spec.split("/")) {
    if (piece === "" || piece === ".") continue;
    if (piece === "..") parts.pop();
    else parts.push(piece);
  }
  const joined = parts.join("/");
  const candidates = [joined];
  for (const ext of CODEMAP_EXTS) candidates.push(joined + ext);
  for (const ext of CODEMAP_EXTS) candidates.push(joined + "/index" + ext);
  for (const candidate of candidates) if (known.has(candidate)) return candidate;
  return null;
}

/**
 * Follow re-export chains: which file really defines `name` in `file`?
 * Returns { file, name } or null. Cycle-guarded by a visited set.
 */
function resolveExportName(files, file, name, visited) {
  const key = file + "::" + name;
  if (visited.has(key)) return null;
  visited.add(key);
  const rec = files[file];
  if (!rec) return null;
  const exact = rec.exports.find((e) => e.name === name);
  if (exact && exact.local) return { file, name: exact.local };
  if (exact && exact.from) return resolveExportName(files, exact.from, exact.sourceName ?? name, visited);
  for (const star of rec.exports) {
    if (star.name !== "*" || !star.from) continue;
    const hit = resolveExportName(files, star.from, name, visited);
    if (hit) return hit;
  }
  return null;
}

function specMapOf(rec) {
  const map = new Map();
  for (const im of rec.imports) if (im.resolved && !map.has(im.spec)) map.set(im.spec, im.resolved);
  return map;
}

export function buildGraph(parsedList) {
  const known = new Set(parsedList.map((p) => p.path));
  const files = {};
  for (const rec of parsedList) {
    const imports = rec.imports.map((im) => ({ ...im, resolved: resolveSpecifier(rec.path, im.spec, known) }));
    const specMap = new Map();
    for (const im of imports) if (im.resolved && !specMap.has(im.spec)) specMap.set(im.spec, im.resolved);
    const exports = rec.exports.map((e) => ({
      ...e,
      from: e.fromSpec ? (specMap.get(e.fromSpec) ?? null) : (e.from ?? null),
    }));
    files[rec.path] = {
      exports,
      imports,
      symbols: rec.symbols.map(({ name, kind, line, end }) => ({ name, kind, line, end })),
      calls: rec.calls, // resolved in the second pass below
    };
  }
  let unresolved = 0;
  for (const rec of Object.values(files)) {
    const sameFile = new Set(rec.symbols.map((s) => s.name));
    const specMap = specMapOf(rec);
    rec.calls = rec.calls.flatMap((c) => {
      if (c.target.kind === "local") {
        if (!sameFile.has(c.to)) return [];
        return [{ from: c.from, to: c.to, file: null, line: c.line }];
      }
      const resolved = specMap.get(c.target.spec);
      if (!resolved) { unresolved++; return []; }
      const hit = resolveExportName(files, resolved, c.target.exportName, new Set());
      return [{ from: c.from, to: hit ? hit.name : c.target.exportName, file: hit ? hit.file : resolved, line: c.line }];
    });
  }
  return { files, unresolved };
}

const displayNames = (im) => {
  if (im.namespace) return im.namespace === "*" ? ["*"] : ["* as " + im.namespace];
  if (im.kind === "dynamic") return ["(dynamic)"];
  if (im.kind === "require") return ["(require)"];
  if (im.sideEffect && im.names.length === 0) return ["(side-effect)"];
  return im.names.map((n) => (n.alias ? n.name + " as " + n.alias : n.name));
};

/** Who imports `path`, transitively? Sorted by depth, then path. */
export function impactClosure(graph, path) {
  const reverse = new Map();
  for (const p of Object.keys(graph.files).sort()) {
    for (const im of graph.files[p].imports) {
      if (!im.resolved) continue;
      if (!reverse.has(im.resolved)) reverse.set(im.resolved, []);
      reverse.get(im.resolved).push({ from: p, via: displayNames(im) });
    }
  }
  const items = [{ path, depth: 0, via: [] }];
  const seen = new Set([path]);
  let frontier = [path];
  let depth = 0;
  while (frontier.length > 0) {
    depth++;
    const next = [];
    const found = [];
    for (const current of frontier) {
      for (const entry of reverse.get(current) ?? []) {
        found.push({ path: entry.from, depth, via: entry.via });
        if (!seen.has(entry.from)) { seen.add(entry.from); next.push(entry.from); }
      }
    }
    if (found.length === 0) break;
    found.sort((a, b) => a.path.localeCompare(b.path));
    items.push(...found);
    frontier = [...new Set(next)].sort();
  }
  return { root: path, items };
}

/** What does `path` depend on, transitively? Sorted by depth, then path. */
export function depsClosure(graph, path) {
  const forward = new Map();
  for (const p of Object.keys(graph.files).sort()) {
    for (const im of graph.files[p].imports) {
      if (!im.resolved) continue;
      if (!forward.has(p)) forward.set(p, []);
      forward.get(p).push({ to: im.resolved, via: displayNames(im) });
    }
  }
  const items = [{ path, depth: 0, via: [] }];
  const seen = new Set([path]);
  let frontier = [path];
  let depth = 0;
  while (frontier.length > 0) {
    depth++;
    const next = [];
    const found = [];
    for (const current of frontier) {
      for (const entry of forward.get(current) ?? []) {
        found.push({ path: entry.to, depth, via: entry.via });
        if (!seen.has(entry.to)) { seen.add(entry.to); next.push(entry.to); }
      }
    }
    if (found.length === 0) break;
    found.sort((a, b) => a.path.localeCompare(b.path));
    items.push(...found);
    frontier = [...new Set(next)].sort();
  }
  return { root: path, items };
}

/** Where does `name` come from, and who calls it? */
export function callersOf(graph, name) {
  const definedIn = [];
  const calls = [];
  for (const p of Object.keys(graph.files).sort()) {
    const rec = graph.files[p];
    for (const sym of rec.symbols) {
      if (sym.name !== name) continue;
      const exported = rec.exports.some((e) => e.name === name || e.local === name);
      definedIn.push({ file: p, kind: sym.kind, line: sym.line, exported });
    }
    for (const call of rec.calls) {
      if (call.to !== name) continue;
      calls.push({ file: p, from: call.from, line: call.line });
    }
  }
  calls.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  return { name, definedIn, calls };
}

/** Import cycles: self-loops and strongly connected components of size > 1. */
export function findCycles(graph) {
  const paths = Object.keys(graph.files).sort();
  const known = new Set(paths);
  const edges = new Map(paths.map((p) => [p, new Set()]));
  for (const p of paths) {
    for (const im of graph.files[p].imports) {
      if (im.resolved && known.has(im.resolved)) edges.get(p).add(im.resolved);
    }
  }
  const selfLoops = paths.filter((p) => edges.get(p).has(p)).map((p) => [p]);
  // Iterative Tarjan over the sorted import edges.
  const order = new Map();
  const low = new Map();
  const onStack = new Set();
  const stack = [];
  const parentOf = new Map();
  const components = [];
  let counter = 0;
  const strongConnect = (root) => {
    const work = [[root, 0]];
    order.set(root, counter); low.set(root, counter); counter++;
    stack.push(root); onStack.add(root);
    while (work.length > 0) {
      const frame = work[work.length - 1];
      const [node, edgeIdx] = frame;
      const list = [...edges.get(node)].sort();
      if (edgeIdx < list.length) {
        frame[1] = edgeIdx + 1;
        const next = list[edgeIdx];
        if (!order.has(next)) {
          order.set(next, counter); low.set(next, counter); counter++;
          stack.push(next); onStack.add(next);
          parentOf.set(next, node);
          work.push([next, 0]);
        } else if (onStack.has(next)) {
          low.set(node, Math.min(low.get(node), order.get(next)));
        }
      } else {
        work.pop();
        const parent = parentOf.get(node);
        if (parent !== undefined) low.set(parent, Math.min(low.get(parent), low.get(node)));
        if (low.get(node) === order.get(node)) {
          const component = [];
          let member;
          do {
            member = stack.pop();
            onStack.delete(member);
            component.push(member);
          } while (member !== node);
          if (component.length > 1) components.push(component.sort());
        }
      }
    }
  };
  for (const p of paths) if (!order.has(p)) strongConnect(p);
  const canonical = (component) => {
    const min = component.reduce((a, b) => (a < b ? a : b));
    const at = component.indexOf(min);
    return [...component.slice(at), ...component.slice(0, at)];
  };
  return [...selfLoops, ...components.map(canonical)]
    .sort((a, b) => a.join("|").localeCompare(b.join("|")));
}
