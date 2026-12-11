/**
 * The code map JavaScript/TypeScript parser — a verbatim move of the parser
 * half of codemap-core.mjs (plan v2, Task 2: one parser per language). Pure
 * parsing; no I/O, no git, no dependencies (CODESTYLE §2).
 *
 * Contract:
 *   parseJsFile(source, posixPath) → { path, exports, imports, symbols, calls }
 *   resolveSpecifier(fromPosix, spec, known) → posix path in `known` or null
 *
 * The parser is heuristic by design: a masking pass blanks strings, template
 * literals (interpolations included), comments, and regex literals at a 1:1
 * length, so every offset and line number of the masked text matches the
 * original. Known blind spots, accepted in v1 and kept in v2:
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
 */

import { ID, ID_BODY, ID_HEAD, isIdentifier, lineStarts, lineOf, braceDepthAt, bodyRange } from "./codemap-text.mjs";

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
    const line = lineOf(starts, m.index + m[1].length);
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
      // The clause ends at the `from` — the rest of the file must not leak into
      // this record (a later `export *` or a later import list).
      const clause = found.clause;
      const names = [];
      let namespace = null;
      const starMatch = clause.match(NS_CLAUSE_RE);
      if (starMatch && clause.slice(starMatch.index).startsWith("*")) namespace = starMatch[1] ?? "*";
      const listMatch = clause.match(LIST_CLAUSE_RE);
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
    symbols.push({ name, kind, line: lineOf(starts, m.index + m[1].length), end: lineOf(starts, range.end) });
  }
  VAR_RE.lastIndex = 0;
  while ((m = VAR_RE.exec(masked)) !== null) {
    if (depth[m.index] !== 0) continue;
    const range = bodyRange(masked, m.index + m[0].length);
    symbols.push({
      name: m[3],
      kind: varKind(masked, m.index + m[0].length),
      line: lineOf(starts, m.index + m[1].length),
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
    const line = lineOf(starts, m.index + m[1].length);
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
    const line = lineOf(starts, m.index + m[1].length);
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
    const restTrim = rest.replace(/^\s+/, "");
    const starMatch = /^\*(?:\s*as\s+(" + ID +))?/u.exec(restTrim);
    // The list clause belongs to THIS export — a later export's braces must
    // not be adopted here.
    const listMatch = restTrim.startsWith("{") ? restTrim.match(LIST_CLAUSE_RE) : null;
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

export function parseJsFile(source, posixPath) {
  if (typeof source !== "string" || typeof posixPath !== "string") {
    throw new Error("parseJsFile expects (source: string, posixPath: string)");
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
  for (const ext of CODEMAP_JS_EXTS) candidates.push(joined + ext);
  for (const ext of CODEMAP_JS_EXTS) candidates.push(joined + "/index" + ext);
  for (const candidate of candidates) if (known.has(candidate)) return candidate;
  return null;
}

export const CODEMAP_JS_EXTS = [".mjs", ".ts", ".js"];
