/**
 * The code map core — language dispatch, graph building, and graph queries.
 * No I/O, no git, no dependencies (CODESTYLE §2).
 *
 * Contract:
 *   CODEMAP_EXTS                     — the mapped extensions, in default-include order
 *   parseFile(source, posixPath)     → { path, exports, imports, symbols, calls }
 *   buildGraph(parsedList)           → { files: { <posix>: record }, unresolved }
 *   impactClosure(graph, path)       → { root, items: [{ path, depth, via }] }
 *   depsClosure(graph, path)         → { root, items: [{ path, depth, via }] }
 *   callersOf(graph, name)           → { name, definedIn: [...], calls: [...] }
 *   findCycles(graph)                → [[posix, ...], ...] — self-loops and SCC > 1
 *
 * Languages (plan v2 — docs/plans/2026-12-10-codemap-python-rust.md): the
 * parser is picked by the path extension; `.pyi` parses as Python but is not
 * in the default include. One parser per language owns its masking pass and
 * grammar (codemap-js / codemap-python / codemap-rust); the record shape is
 * identical everywhere, the language is re-derived from the path at graph
 * build time, and resolution always re-runs fresh — that is why a parser
 * change needs no shape bump. The queries below are language-agnostic.
 *
 * The parsers are heuristic by design; each states its blind spots in its
 * own header. Two classes of call sites are left out, on purpose and out
 * loud, in every language: calls whose name matches neither a same-file
 * symbol nor an import binding are dropped at parse time, and calls bound
 * to an import whose specifier cannot resolve are kept only as counts —
 * buildGraph reports them as `unresolved` (CODESTYLE §9: not silently).
 *
 * One deliberate exception: a py spec whose module resolves to the importing
 * file itself (`from . import x` in the package `__init__`, with `x` defined
 * there) anchors nothing — the import edge stays null in the first pass, so
 * findCycles never reports a synthetic self-loop, and the second pass
 * resolves the bound call through the file's own exports instead.
 */

import { parseJsFile, resolveSpecifier } from "./codemap-js.mjs";
import { parsePythonFile, resolvePythonModule, pythonNameFallback } from "./codemap-python.mjs";
import { parseRustFile, buildRustModuleMap, resolveRustPath } from "./codemap-rust.mjs";

export const CODEMAP_SHAPE_VERSION = 1;

export const CODEMAP_EXTS = [".mjs", ".ts", ".js", ".py", ".rs"];

const LANG_BY_EXT = {
  ".mjs": "js",
  ".js": "js",
  ".ts": "js",
  ".py": "py",
  ".pyi": "py",
  ".rs": "rs",
};

function langOf(posixPath) {
  const at = posixPath.lastIndexOf(".");
  const ext = at === -1 ? "" : posixPath.slice(at).toLowerCase();
  return LANG_BY_EXT[ext] ?? "js";
}

export function parseFile(source, posixPath) {
  if (typeof source !== "string" || typeof posixPath !== "string") {
    throw new Error("parseFile expects (source: string, posixPath: string)");
  }
  const lang = langOf(posixPath);
  if (lang === "py") return parsePythonFile(source, posixPath);
  if (lang === "rs") return parseRustFile(source, posixPath);
  return parseJsFile(source, posixPath);
}

/** One import record → a known file, or null (stays loud in `unresolved`). */
function resolveImportRecord(fromPath, im, known, lang, rustMaps) {
  if (lang === "py") {
    const exact = resolvePythonModule(fromPath, im.spec, known, im.names.length === 0);
    if (exact === fromPath && im.names.length > 0) {
      // `from . import x` inside the package `__init__`: the spec anchors the
      // package to itself — the real file edge is the first named submodule
      return pythonNameFallback(fromPath, im.spec, im.names[0].name, known) ?? null;
    }
    return exact;
  }
  if (lang === "rs") {
    if (im.kind === "mod") {
      const parent = rustMaps.fileToModule.get(fromPath) ?? null;
      if (!parent) return null;
      return rustMaps.moduleToFile.get(parent + "::" + im.spec) ?? null;
    }
    return resolveRustPath(fromPath, im.spec, rustMaps)?.file ?? null;
  }
  return resolveSpecifier(fromPath, im.spec, known);
}

/** `from` of a re-export record: JS via the spec map, Rust via the module map. */
function fromSpecTarget(fromPath, fromSpec, specMap, lang, rustMaps) {
  if (lang === "rs") return resolveRustPath(fromPath, fromSpec, rustMaps)?.file ?? null;
  return specMap.get(fromSpec) ?? null;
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
  const rustMaps = buildRustModuleMap(
    parsedList.filter((r) => langOf(r.path) === "rs"),
    known,
  );
  const files = {};
  for (const rec of parsedList) {
    const lang = langOf(rec.path);
    const imports = rec.imports.map((im) => ({
      ...im,
      resolved: resolveImportRecord(rec.path, im, known, lang, rustMaps),
    }));
    const specMap = new Map();
    for (const im of imports) if (im.resolved && !specMap.has(im.spec)) specMap.set(im.spec, im.resolved);
    const exports = rec.exports.map((e) => ({
      ...e,
      from: e.fromSpec ? fromSpecTarget(rec.path, e.fromSpec, specMap, lang, rustMaps) : (e.from ?? null),
    }));
    files[rec.path] = {
      exports,
      imports,
      symbols: rec.symbols.map(({ name, kind, line, end }) => ({ name, kind, line, end })),
      calls: rec.calls, // resolved in the second pass below
    };
  }
  let unresolved = 0;
  for (const [path, rec] of Object.entries(files)) {
    const lang = langOf(path);
    const sameFile = new Set(rec.symbols.map((s) => s.name));
    const specMap = specMapOf(rec);
    rec.calls = rec.calls.flatMap((c) => {
      if (c.target.kind === "local") {
        if (!sameFile.has(c.to)) return [];
        return [{ from: c.from, to: c.to, file: null, line: c.line }];
      }
      const resolved = specMap.get(c.target.spec);
      if (!resolved && lang === "py") {
        // `from . import x` in the package `__init__`, x defined locally: the
        // spec anchors the package to the importing file itself — the call
        // resolves through its own exports. The import EDGE stays null (set
        // in the first pass), so findCycles never sees a synthetic self-loop.
        if (resolvePythonModule(path, c.target.spec, known, false) === path) {
          const own = resolveExportName(files, path, c.target.exportName, new Set());
          if (own) return [{ from: c.from, to: own.name, file: own.file, line: c.line }];
        }
      }
      if (!resolved) { unresolved++; return []; }
      let hit = resolveExportName(files, resolved, c.target.exportName, new Set());
      if (!hit && lang === "py") {
        // `from pkg import x` where x is a submodule, not an export
        const sub = pythonNameFallback(path, c.target.spec, c.target.exportName, known);
        if (sub) hit = { file: sub, name: c.target.exportName };
      }
      return [{ from: c.from, to: hit ? hit.name : c.target.exportName, file: hit ? hit.file : resolved, line: c.line }];
    });
  }
  return { files, unresolved };
}

const displayNames = (im) => {
  if (im.label) return [im.label];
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
